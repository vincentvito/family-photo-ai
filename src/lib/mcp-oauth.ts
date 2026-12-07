import { createHmac, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { challengeFor, hashSecret, hasAdminRole, newSecret } from "@/lib/agent-access";

export const MCP_SCOPE = "stats:read";
export class OAuthError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function mcpOrigin() {
  const u = new URL(
    process.env.FAMILYSHOOT_MCP_ORIGIN ??
      process.env.BETTER_AUTH_URL ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "https://familyshoot.com",
  );
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== "/" ||
    (u.protocol !== "https:" &&
      !(
        process.env.NODE_ENV !== "production" &&
        u.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(u.hostname)
      ))
  )
    throw new Error("Invalid MCP origin configuration");
  return u.origin;
}
export const mcpResource = () => `${mcpOrigin()}/api/mcp`;
export function oauthJson(value: unknown, status = 200, headers: HeadersInit = {}) {
  return Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      Pragma: "no-cache",
      "Referrer-Policy": "no-referrer",
      ...headers,
    },
  });
}
export function oauthFailure(error: unknown) {
  if (error instanceof OAuthError)
    return oauthJson(
      { error: error.code, error_description: error.message },
      error.status,
      error.status === 429 ? { "Retry-After": "60" } : {},
    );
  console.error("Familyshoot MCP request failed", error instanceof Error ? error.name : "unknown");
  return oauthJson(
    { error: "server_error", error_description: "The connector is unavailable. Try again later." },
    503,
  );
}
export function challengeResponse() {
  return oauthJson(
    {
      error: "invalid_token",
      error_description: "Connect with an active Familyshoot admin account.",
    },
    401,
    {
      "WWW-Authenticate": `Bearer resource_metadata="${mcpOrigin()}/.well-known/oauth-protected-resource/api/mcp", scope="${MCP_SCOPE}"`,
    },
  );
}
export function checkOrigin(req: Request, required = false) {
  const origin = req.headers.get("origin");
  const allowed = new Set([
    mcpOrigin(),
    "https://claude.ai",
    "https://chatgpt.com",
    "https://antigravity.google",
    "https://antigravity.google.com",
    ...(process.env.FAMILYSHOOT_MCP_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  ]);
  if ((required && origin !== mcpOrigin()) || (origin !== null && !allowed.has(origin)))
    throw new OAuthError("access_denied", "Request origin is not allowed.", 403);
}
// Browser MCP clients need the same guarded access as server-to-server clients.
// Never enable cookie credentials: these endpoints use explicit bearer tokens.
export function withMcpCors(
  handler: (req: Request) => Response | Promise<Response>,
  methods: readonly string[],
) {
  return async (req: Request): Promise<Response> => {
    try {
      checkOrigin(req);
    } catch (error) {
      return oauthFailure(error);
    }
    const allowedHeaders = [
      "authorization",
      "content-type",
      "accept",
      "mcp-protocol-version",
      "mcp-session-id",
      "last-event-id",
    ];
    let response: Response;
    try {
      if (req.method === "OPTIONS") {
        const requestedMethod = req.headers.get("access-control-request-method");
        const requestedHeaders = (req.headers.get("access-control-request-headers") ?? "")
          .split(",")
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean);
        if (
          !requestedMethod ||
          !methods.includes(requestedMethod) ||
          requestedHeaders.some((value) => !allowedHeaders.includes(value))
        ) {
          throw new OAuthError("access_denied", "Unsupported cross-origin request.", 403);
        }
        response = new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Methods": methods.join(", "),
            "Access-Control-Allow-Headers": allowedHeaders.join(", "),
            "Access-Control-Max-Age": "600",
            "Cache-Control": "no-store",
          },
        });
      } else response = await handler(req);
    } catch (error) {
      response = oauthFailure(error);
    }
    response.headers.append("Vary", "Origin");
    const origin = req.headers.get("origin");
    if (origin) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set(
        "Access-Control-Expose-Headers",
        "WWW-Authenticate, MCP-Session-Id, Retry-After",
      );
    }
    return response;
  };
}
export async function readBody(req: Request, max = 16384) {
  if (Number(req.headers.get("content-length") ?? 0) > max)
    throw new OAuthError("invalid_request", "Request is too large.", 413);
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new OAuthError("invalid_request", "Request is too large.", 413);
      }
      chunks.push(item.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}
export async function formBody(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded")
    throw new OAuthError("invalid_request", "Use application/x-www-form-urlencoded.", 415);
  const p = new URLSearchParams(await readBody(req));
  for (const key of p.keys())
    if (p.getAll(key).length !== 1)
      throw new OAuthError("invalid_request", "Repeated parameters are not allowed.");
  return p;
}
// Durable global ceilings protect this private two-admin service, including serverless instances.
export async function rateLimit(key: string, limit: number) {
  const rows = await db.execute(
    sql`insert into familyphotoai.mcp_rate_limits (key,window_start,requests) values (${key},date_trunc('minute',now()),1) on conflict(key) do update set requests=case when familyphotoai.mcp_rate_limits.window_start=date_trunc('minute',now()) then familyphotoai.mcp_rate_limits.requests+1 else 1 end, window_start=date_trunc('minute',now()) returning requests`,
  );
  if (Number(rows[0]?.requests) > limit)
    throw new OAuthError(
      "temporarily_unavailable",
      "Too many requests. Try again in one minute.",
      429,
    );
}
function loopback(u: URL) {
  return (
    u.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(u.hostname) &&
    !u.hash &&
    !u.username &&
    !u.password
  );
}
export function allowedRedirect(value: string) {
  try {
    // DCR is client-neutral. Registration does not grant data access: every
    // callback is still bound to its client, signed admin consent, and PKCE.
    if (value.length > 2048 || /[\u0000-\u0020\u007f\\#]/.test(value)) return false;
    const u = new URL(value);
    // Chromium does not support IPv6 literals in CSP host sources. Reject them
    // at registration instead of accepting a callback the consent page blocks.
    if (
      u.username ||
      u.password ||
      u.hash ||
      u.hostname.includes("*") ||
      u.hostname.startsWith("[")
    )
      return false;
    return u.protocol === "https:" || loopback(u);
  } catch {
    return false;
  }
}
export function redirectMatches(registered: string, requested: string) {
  if (!allowedRedirect(requested)) return false;
  if (registered === requested) return true;
  const a = new URL(registered),
    b = new URL(requested);
  // RFC 8252 permits only the ephemeral port to vary. Comparing parsed paths
  // would also accept dot-segment and URL normalization changes.
  const withoutPort = (value: string) =>
    value.replace(/^(http:\/\/(?:localhost|127\.0\.0\.1))(?::\d+)?(?=[/?]|$)/i, "$1");
  return loopback(a) && loopback(b) && withoutPort(registered) === withoutPort(requested);
}
export async function registerClient(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new OAuthError("invalid_client_metadata", "Invalid client metadata.");
  const p = input as Record<string, unknown>;
  const redirects = p.redirect_uris;
  if (
    !Array.isArray(redirects) ||
    redirects.length < 1 ||
    redirects.length > 8 ||
    redirects.some((x) => typeof x !== "string" || !allowedRedirect(x))
  )
    throw new OAuthError("invalid_redirect_uri", "Redirect URI is not allowed.");
  if (p.token_endpoint_auth_method !== undefined && p.token_endpoint_auth_method !== "none")
    throw new OAuthError("invalid_client_metadata", "Only public clients with PKCE are supported.");
  if (
    p.grant_types !== undefined &&
    (!Array.isArray(p.grant_types) ||
      p.grant_types.some((x) => !["authorization_code", "refresh_token"].includes(String(x))))
  )
    throw new OAuthError("invalid_client_metadata", "Unsupported grant type.");
  if (
    p.response_types !== undefined &&
    (!Array.isArray(p.response_types) || p.response_types.some((x) => x !== "code"))
  )
    throw new OAuthError("invalid_client_metadata", "Only code responses are supported.");
  const name = typeof p.client_name === "string" ? p.client_name.trim() : "MCP client";
  if (!name || name.length > 100 || /[\x00-\x1f]/.test(name))
    throw new OAuthError("invalid_client_metadata", "Invalid client name.");
  const uris = [...new Set(redirects as string[])].sort();
  // Registration is public metadata, not a credential. Reuse equivalent registrations.
  const id = `fsm_client_${hashSecret(JSON.stringify([name, uris]))}`;
  await db.execute(
    sql`insert into familyphotoai.mcp_clients(id,name,redirect_uris) values (${id},${name},${JSON.stringify(uris)}) on conflict(id) do nothing`,
  );
  return {
    client_id: id,
    client_name: name,
    redirect_uris: uris,
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  };
}
const required = (p: URLSearchParams, key: string) => {
  const v = p.get(key);
  if (!v || p.getAll(key).length !== 1)
    throw new OAuthError("invalid_request", `Missing or repeated ${key}.`);
  return v;
};
export async function authorizationRequest(p: URLSearchParams) {
  for (const key of p.keys())
    if (p.getAll(key).length !== 1)
      throw new OAuthError("invalid_request", "Repeated parameters are not allowed.");
  const clientId = required(p, "client_id"),
    redirect = required(p, "redirect_uri");
  const clients = await db.execute(
    sql`select id,name,redirect_uris from familyphotoai.mcp_clients where id=${clientId}`,
  );
  if (!clients[0]) throw new OAuthError("invalid_client", "Unknown OAuth client.");
  const client = clients[0];
  if (
    !(JSON.parse(client.redirect_uris as string) as string[]).some((r) =>
      redirectMatches(r, redirect),
    )
  )
    throw new OAuthError("invalid_request", "Redirect does not match this client.");
  if (required(p, "response_type") !== "code" || required(p, "code_challenge_method") !== "S256")
    throw new OAuthError("invalid_request", "Use authorization code with S256 PKCE.");
  const challenge = required(p, "code_challenge"),
    state = required(p, "state");
  if (!/^[A-Za-z0-9_-]{43}$/.test(challenge) || state.length > 1024)
    throw new OAuthError("invalid_request", "Invalid challenge or state.");
  const resource = required(p, "resource");
  if (resource !== mcpResource())
    throw new OAuthError("invalid_target", "The resource must match the Familyshoot MCP URL.");
  const scopes = (p.get("scope") ?? MCP_SCOPE).split(" ").filter(Boolean);
  if (!scopes.includes(MCP_SCOPE) || scopes.some((s) => ![MCP_SCOPE, "offline_access"].includes(s)))
    throw new OAuthError("invalid_scope", "Only read-only statistics access is supported.");
  return {
    clientId,
    clientName: String(client.name),
    redirect,
    challenge,
    state,
    resource,
    scope: [...new Set(scopes)].sort().join(" "),
  };
}
export async function activeAdmin(userId: string) {
  const rows = await db.execute(
    sql`select role,banned from familyphotoai."user" where id=${userId}`,
  );
  if (!rows[0] || !hasAdminRole(rows[0].role as string | null, rows[0].banned as boolean))
    throw new OAuthError("access_denied", "Only active Familyshoot admins can connect.", 403);
}
export function consentSignature(userId: string, query: string, expires: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Auth secret is not configured");
  return createHmac("sha256", secret)
    .update(JSON.stringify(["mcp-consent-v1", userId, query, expires]))
    .digest("hex");
}
export function verifyConsent(userId: string, query: string, expires: string, signature: string) {
  if (
    !/^\d{13}$/.test(expires) ||
    Number(expires) < Date.now() ||
    Number(expires) > Date.now() + 600000 ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(consentSignature(userId, query, expires), "hex"),
    )
  )
    throw new OAuthError("access_denied", "Consent expired. Connect again.", 403);
}
// All OAuth callback responses identify this issuer (RFC 9207), including denial.
// Callers must first validate the redirect against the registered client.
export function authorizationCallback(
  redirect: string,
  state: string,
  result: { code: string } | { error: string },
) {
  const url = new URL(redirect);
  url.searchParams.set("iss", mcpOrigin());
  url.searchParams.set("state", state);
  for (const [key, value] of Object.entries(result)) url.searchParams.set(key, value);
  return url.toString();
}
export async function issueCode(userId: string, p: URLSearchParams) {
  const a = await authorizationRequest(p);
  await activeAdmin(userId);
  await db.execute(sql`delete from familyphotoai.mcp_codes where expires_at < now()`);
  const code = newSecret();
  await db.execute(
    sql`insert into familyphotoai.mcp_codes(code_hash,user_id,client_id,redirect_uri,challenge,resource,scope,expires_at) values (${hashSecret(code)},${userId},${a.clientId},${a.redirect},${a.challenge},${a.resource},${a.scope},now()+interval '2 minutes')`,
  );
  return authorizationCallback(a.redirect, a.state, { code });
}
type Executor = Pick<typeof db, "execute">;
async function tokenPair(tx: Executor, grant: { id: string; scope: string }) {
  const access = `fsm_at_${newSecret()}`,
    refresh = grant.scope.split(" ").includes("offline_access") ? `fsm_rt_${newSecret()}` : null;
  await tx.execute(
    sql`insert into familyphotoai.mcp_tokens(access_hash,refresh_hash,grant_id,access_expires_at) values (${hashSecret(access)},${refresh ? hashSecret(refresh) : null},${grant.id},now()+interval '1 hour')`,
  );
  return {
    access_token: access,
    token_type: "Bearer",
    expires_in: 3600,
    scope: grant.scope,
    ...(refresh ? { refresh_token: refresh } : {}),
  };
}
export async function exchangeOAuth(p: URLSearchParams) {
  const client = required(p, "client_id"),
    kind = required(p, "grant_type");
  if (p.has("client_secret"))
    throw new OAuthError("invalid_client", "Public clients must not send a client secret.");
  if (p.has("resource") && p.get("resource") !== mcpResource())
    throw new OAuthError("invalid_target", "Incorrect MCP resource.");
  if (kind === "authorization_code") {
    const code = required(p, "code"),
      verifier = required(p, "code_verifier"),
      redirect = required(p, "redirect_uri");
    if (!/^[A-Za-z0-9_-]{43}$/.test(code) || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier))
      throw new OAuthError("invalid_grant", "Invalid authorization code.");
    return db.transaction(async (tx) => {
      const rows = await tx.execute(
        sql`delete from familyphotoai.mcp_codes c using familyphotoai."user" u where c.code_hash=${hashSecret(code)} and c.client_id=${client} and c.redirect_uri=${redirect} and c.challenge=${challengeFor(verifier)} and c.resource=${mcpResource()} and c.expires_at>now() and u.id=c.user_id and not u.banned and 'admin'=any(string_to_array(lower(replace(coalesce(u.role,''),' ','')),',')) returning c.user_id,c.scope`,
      );
      if (!rows[0])
        throw new OAuthError("invalid_grant", "Code expired, was used, or access was removed.");
      const id = newSecret(),
        scope = String(rows[0].scope);
      await tx.execute(
        sql`insert into familyphotoai.mcp_grants(id,user_id,client_id,resource,scope,expires_at) values (${id},${rows[0].user_id},${client},${mcpResource()},${scope},now()+interval '30 days')`,
      );
      return tokenPair(tx, { id, scope });
    });
  }
  if (kind !== "refresh_token")
    throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
  const refresh = required(p, "refresh_token");
  if (!/^fsm_rt_[A-Za-z0-9_-]{43}$/.test(refresh))
    throw new OAuthError("invalid_grant", "Invalid refresh token.");
  const result = await db.transaction(async (tx) => {
    const found = await tx.execute(
      sql`select g.id,g.scope,g.expires_at,g.revoked_at,u.role,u.banned from familyphotoai.mcp_tokens t join familyphotoai.mcp_grants g on g.id=t.grant_id join familyphotoai."user" u on u.id=g.user_id where t.refresh_hash=${hashSecret(refresh)} and g.client_id=${client} and g.resource=${mcpResource()} for update of g`,
    );
    const grant = found[0];
    if (!grant || grant.revoked_at || new Date(grant.expires_at as string).getTime() <= Date.now())
      return null;
    const token = await tx.execute(
      sql`select refresh_used_at from familyphotoai.mcp_tokens where refresh_hash=${hashSecret(refresh)}`,
    );
    if (
      token[0].refresh_used_at ||
      !hasAdminRole(grant.role as string | null, grant.banned as boolean)
    ) {
      await tx.execute(
        sql`update familyphotoai.mcp_grants set revoked_at=now() where id=${grant.id}`,
      );
      return null; // Commit revocation before returning invalid_grant.
    }
    const requestedScopes = [...new Set((p.get("scope") ?? "").split(" ").filter(Boolean))]
      .sort()
      .join(" ");
    const grantedScopes = [...new Set(String(grant.scope).split(" ").filter(Boolean))]
      .sort()
      .join(" ");
    if (p.has("scope") && requestedScopes !== grantedScopes)
      throw new OAuthError("invalid_scope", "Refresh must retain the granted scope.");
    await tx.execute(
      sql`update familyphotoai.mcp_tokens set refresh_used_at=now() where refresh_hash=${hashSecret(refresh)}`,
    );
    return tokenPair(tx, { id: String(grant.id), scope: String(grant.scope) });
  });
  if (!result)
    throw new OAuthError(
      "invalid_grant",
      "Refresh token expired, was reused, or access was removed. Connect again.",
    );
  return result;
}
export async function requireMcp(req: Request) {
  const token = req.headers
    .get("authorization")
    ?.match(/^Bearer (fsm_at_[A-Za-z0-9_-]{43})$/i)?.[1];
  if (!token) throw new OAuthError("invalid_token", "Admin sign-in is required.", 401);
  const rows = await db.execute(
    sql`select g.id,g.user_id,g.scope,u.role,u.banned from familyphotoai.mcp_tokens t join familyphotoai.mcp_grants g on g.id=t.grant_id join familyphotoai."user" u on u.id=g.user_id where t.access_hash=${hashSecret(token)} and t.access_expires_at>now() and g.expires_at>now() and g.revoked_at is null and g.resource=${mcpResource()}`,
  );
  const row = rows[0];
  if (
    !row ||
    !hasAdminRole(row.role as string | null, row.banned as boolean) ||
    !String(row.scope).split(" ").includes(MCP_SCOPE)
  )
    throw new OAuthError("invalid_token", "Admin access expired or was removed.", 401);
  return { grantId: String(row.id), userId: String(row.user_id) };
}
export async function revokeOAuth(p: URLSearchParams) {
  const token = required(p, "token"),
    client = required(p, "client_id");
  await db.execute(
    sql`update familyphotoai.mcp_grants set revoked_at=coalesce(revoked_at,now()) where client_id=${client} and id in (select grant_id from familyphotoai.mcp_tokens where access_hash=${hashSecret(token)} or refresh_hash=${hashSecret(token)})`,
  );
}
