import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth-helpers";
import {
  activeAdmin,
  checkOrigin,
  consentSignature,
  formBody,
  mcpOrigin,
  OAuthError,
  oauthFailure,
  verifyConsent,
} from "@/lib/mcp-oauth";
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  // Preserve Origin on same-origin form POSTs; omit referrers to external callbacks.
  "Referrer-Policy": "same-origin",
};
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user)
      return new Response(null, {
        status: 303,
        headers: { ...headers, Location: `${mcpOrigin()}/sign-in?next=%2Fadmin%2Fconnectors` },
      });
    await activeAdmin(user.id);
    const rows = await db.execute(
      sql`select g.id,c.name,g.created_at,g.expires_at from familyphotoai.mcp_grants g join familyphotoai.mcp_clients c on c.id=g.client_id where g.user_id=${user.id} and g.revoked_at is null and g.expires_at>now() order by g.created_at desc limit 100`,
    );
    const expires = String(Date.now() + 600000);
    const items = rows
      .map(
        (row) =>
          `<li><strong>${esc(String(row.name))}</strong><p>Expires: ${esc(new Date(row.expires_at as string).toISOString())}</p><form method="post"><input type="hidden" name="grant" value="${esc(String(row.id))}"><input type="hidden" name="expires" value="${expires}"><input type="hidden" name="signature" value="${consentSignature(user.id, `revoke:${row.id}`, expires)}"><button>Revoke connection</button></form></li>`,
      )
      .join("");
    return new Response(
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Familyshoot connections</title><style>body{font:16px/1.6 system-ui;background:#fbf8f3;color:#292524;padding:24px}main{max-width:640px;margin:auto}li{background:white;padding:24px;margin:16px 0;list-style:none;border-radius:12px}ul{padding:0}button{font:inherit;cursor:pointer;padding:8px 16px}</style><main><h1>Your MCP connections</h1><p>These apps can read aggregate Familyshoot reports. Revocation blocks access and refresh immediately.</p>${rows.length ? `<ul>${items}</ul>` : "<p>No active connections.</p>"}<p>Showing up to 100 active connections. CLI sessions are separate.</p><a href="/admin">Back to admin</a></main></html>`,
      { headers },
    );
  } catch (error) {
    return oauthFailure(error);
  }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req, true);
    const user = await getCurrentUser();
    if (!user) throw new OAuthError("access_denied", "Sign in to revoke your connection.", 403);
    const p = await formBody(req),
      grant = p.get("grant") ?? "";
    verifyConsent(user.id, `revoke:${grant}`, p.get("expires") ?? "", p.get("signature") ?? "");
    await db.execute(
      sql`update familyphotoai.mcp_grants set revoked_at=now() where id=${grant} and user_id=${user.id}`,
    );
    return new Response(null, {
      status: 303,
      headers: { ...headers, Location: `${mcpOrigin()}/admin/connectors` },
    });
  } catch (error) {
    return oauthFailure(error);
  }
}
