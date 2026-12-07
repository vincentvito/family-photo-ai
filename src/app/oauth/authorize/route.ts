import { getCurrentUser } from "@/lib/auth-helpers";
import { authorizationCsp } from "@/lib/agent-access";
import {
  activeAdmin,
  authorizationCallback,
  authorizationRequest,
  checkOrigin,
  consentSignature,
  formBody,
  issueCode,
  mcpOrigin,
  OAuthError,
  oauthFailure,
  rateLimit,
  verifyConsent,
} from "@/lib/mcp-oauth";
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  // Preserve Origin on same-origin form POSTs; omit referrers to external callbacks.
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    if (url.search.length > 8192) throw new OAuthError("invalid_request", "Request is too large.");
    await rateLimit("authorize", 120);
    const a = await authorizationRequest(url.searchParams);
    const user = await getCurrentUser();
    if (!user)
      return new Response(null, {
        status: 303,
        headers: {
          ...headers,
          Location: `${mcpOrigin()}/sign-in?next=${encodeURIComponent("/oauth/authorize" + url.search)}`,
        },
      });
    await activeAdmin(user.id);
    const query = url.searchParams.toString(),
      expires = String(Date.now() + 600000),
      signature = consentSignature(user.id, query, expires);
    const destination = new URL(a.redirect);
    const hidden = Object.entries({ query, expires, signature })
      .map(([key, value]) => `<input type="hidden" name="${key}" value="${escape(value)}">`)
      .join("");
    return new Response(
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Connect Familyshoot</title><style>body{font:16px/1.6 system-ui;background:#fbf8f3;color:#292524;padding:24px}main{max-width:520px;margin:8vh auto;padding:32px;background:white;border:1px solid #e7e0d8;border-radius:16px}button{font:inherit;padding:12px 20px;border:1px solid;border-radius:8px;cursor:pointer}button[value=allow]{background:#292524;color:white}button:focus-visible{outline:3px solid #cc6d50;outline-offset:4px}</style><main><h1>Connect Familyshoot reports</h1><p><strong>${escape(a.clientName)}</strong> requests read-only access to aggregate product reports. Client names are supplied by the connecting app.</p><p>Return to: <strong>${escape(destination.host)}</strong></p>${destination.protocol === "http:" ? "<p>This is a local app. Another local process can claim a callback port. Continue only if you started this connection.</p>" : ""}<p>This connection cannot change product data or read customer photos or private text. Access lasts up to 30 days${a.scope.includes("offline_access") ? ", with automatic refresh" : ""}.</p><form method="post">${hidden}<button name="decision" value="allow">Connect read-only reports</button> <button name="decision" value="deny">Cancel</button></form><p>You can revoke connections from the Familyshoot admin connector page.</p></main></html>`,
      { headers: { ...headers, "Content-Security-Policy": authorizationCsp(a.redirect) } },
    );
  } catch (error) {
    return oauthFailure(error);
  }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req, true);
    await rateLimit("consent", 60);
    const user = await getCurrentUser();
    if (!user) throw new OAuthError("access_denied", "Sign in as an admin.", 403);
    await activeAdmin(user.id);
    const body = await formBody(req),
      query = body.get("query") ?? "";
    verifyConsent(user.id, query, body.get("expires") ?? "", body.get("signature") ?? "");
    const p = new URLSearchParams(query),
      a = await authorizationRequest(p);
    let location: string;
    if (body.get("decision") === "allow") location = await issueCode(user.id, p);
    else {
      location = authorizationCallback(a.redirect, a.state, { error: "access_denied" });
    }
    return new Response(null, { status: 303, headers: { ...headers, Location: location } });
  } catch (error) {
    return oauthFailure(error);
  }
}
