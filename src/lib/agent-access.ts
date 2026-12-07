import { createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

export const hashSecret = (value: string) => createHash("sha256").update(value).digest("hex");
export const challengeFor = (value: string) =>
  createHash("sha256").update(value).digest("base64url");
export const newSecret = () => randomBytes(32).toString("base64url");
// Call only after redirect validation. Chrome/Safari apply form-action to the
// final callback redirect as well as to the same-origin consent POST.
export function authorizationCsp(validatedRedirect: string) {
  const destination = new URL(validatedRedirect);
  if (!["http:", "https:"].includes(destination.protocol))
    throw new Error("Invalid callback protocol");
  return `default-src 'none'; style-src 'unsafe-inline'; form-action 'self' ${destination.origin}; frame-ancestors 'none'; base-uri 'none'`;
}
export function hasAdminRole(role: string | null, banned: boolean) {
  return !banned && !!role?.split(",").some((r) => r.trim().toLowerCase() === "admin");
}
export function validRedirect(value: string) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "http:" &&
      u.hostname === "127.0.0.1" &&
      !!u.port &&
      Number(u.port) >= 1024 &&
      u.pathname === "/callback" &&
      !u.search &&
      !u.hash &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
}
export function validAuthorize(p: URLSearchParams) {
  return (
    validRedirect(p.get("redirect_uri") ?? "") &&
    /^[A-Za-z0-9_-]{43}$/.test(p.get("code_challenge") ?? "") &&
    /^[A-Za-z0-9_-]{32,128}$/.test(p.get("state") ?? "")
  );
}
export class AgentError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function agentJson(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}
export function agentFailure(error: unknown) {
  if (error instanceof AgentError)
    return agentJson({ ok: false, code: error.code, error: error.message }, error.status);
  console.error("Familyshoot agent API failed", error instanceof Error ? error.name : "unknown");
  return agentJson(
    {
      ok: false,
      code: "UNAVAILABLE",
      error: "Report service is unavailable. Check server setup and try again.",
    },
    503,
  );
}
export async function requireAgent(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (fs_[A-Za-z0-9_-]{43})$/)?.[1];
  if (!token) throw new AgentError("AUTH_REQUIRED", "Run familyshoot login.", 401);
  const rows = await db.execute(
    sql`select t.id, t.user_id, t.expires_at, u.role, u.banned from familyphotoai.agent_tokens t join familyphotoai."user" u on u.id=t.user_id where t.token_hash=${hashSecret(token)} and t.revoked_at is null and t.expires_at > now()`,
  );
  const row = rows[0];
  if (!row || !hasAdminRole(row.role as string | null, row.banned as boolean))
    throw new AgentError(
      "AUTH_REQUIRED",
      "Session expired or admin access removed. Run familyshoot login.",
      401,
    );
  return row;
}
// Revocation needs proof of token possession, not a current admin role. A demoted
// admin must still be able to revoke a session before the role is restored.
export async function revokeAgent(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (fs_[A-Za-z0-9_-]{43})$/)?.[1];
  if (!token) throw new AgentError("AUTH_REQUIRED", "Run familyshoot login.", 401);
  await db.execute(
    sql`update familyphotoai.agent_tokens set revoked_at=coalesce(revoked_at,now()) where token_hash=${hashSecret(token)}`,
  );
}
export async function createAuthorization(userId: string, p: URLSearchParams) {
  if (!validAuthorize(p))
    throw new AgentError("INVALID_REQUEST", "Invalid CLI authorization request.");
  await db.execute(sql`delete from familyphotoai.agent_codes where expires_at < now()`);
  const admins = await db.execute(
    sql`select role,banned from familyphotoai."user" where id=${userId}`,
  );
  if (!admins[0] || !hasAdminRole(admins[0].role as string | null, admins[0].banned as boolean))
    throw new AgentError("FORBIDDEN", "Admin access is required.", 403);
  const code = newSecret();
  await db.execute(
    sql`insert into familyphotoai.agent_codes (code_hash,user_id,challenge,redirect_uri,expires_at) values (${hashSecret(code)},${userId},${p.get("code_challenge")},${p.get("redirect_uri")},now()+interval '2 minutes')`,
  );
  const redirect = new URL(p.get("redirect_uri")!);
  redirect.searchParams.set("code", code);
  redirect.searchParams.set("state", p.get("state")!);
  return redirect.toString();
}
export async function exchangeCode(body: { code: string; verifier: string; redirect_uri: string }) {
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(body.code) ||
    !/^[A-Za-z0-9._~-]{43,128}$/.test(body.verifier) ||
    !validRedirect(body.redirect_uri)
  )
    throw new AgentError("INVALID_GRANT", "Invalid authorization code.");
  return db.transaction(async (tx) => {
    const rows = await tx.execute(
      sql`delete from familyphotoai.agent_codes c using familyphotoai."user" u where c.code_hash=${hashSecret(body.code)} and c.challenge=${challengeFor(body.verifier)} and c.redirect_uri=${body.redirect_uri} and c.expires_at>now() and u.id=c.user_id and not u.banned and 'admin'=any(string_to_array(lower(replace(coalesce(u.role,''),' ','')),',')) returning c.user_id`,
    );
    if (!rows[0])
      throw new AgentError("INVALID_GRANT", "Authorization code is invalid or expired.");
    const token = `fs_${newSecret()}`;
    const id = newSecret();
    const expiresAt = new Date(Date.now() + 30 * 86400000);
    await tx.execute(
      sql`insert into familyphotoai.agent_tokens (id,user_id,token_hash,expires_at) values (${id},${rows[0].user_id},${hashSecret(token)},${expiresAt.toISOString()})`,
    );
    return { token, expiresAt: expiresAt.toISOString(), scope: "stats:read" };
  });
}
