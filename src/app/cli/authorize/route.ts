import { getCurrentUser } from "@/lib/auth-helpers";
import {
  agentFailure,
  AgentError,
  createAuthorization,
  hasAdminRole,
  validAuthorize,
  authorizationCsp,
} from "@/lib/agent-access";
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  // Preserve Origin on same-origin form POSTs; omit referrers to external callbacks.
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!validAuthorize(url.searchParams))
    return new Response("Invalid CLI request.", { status: 400, headers });
  const user = await getCurrentUser();
  if (!user)
    return Response.redirect(
      new URL(`/sign-in?next=${encodeURIComponent(url.pathname + url.search)}`, url.origin),
    );
  if (!hasAdminRole(user.role ?? null, user.banned ?? false))
    return new Response("Admin access is required.", { status: 403, headers });
  const fields = ["redirect_uri", "code_challenge", "state"]
    .map(
      (key) => `<input type="hidden" name="${key}" value="${escape(url.searchParams.get(key)!)}">`,
    )
    .join("");
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Familyshoot CLI</title><style>body{font-family:system-ui,sans-serif;background:#fbf8f3;color:#292524;margin:0;padding:24px;line-height:1.6}main{max-width:480px;margin:12vh auto;padding:32px;background:white;border:1px solid #e7e0d8;border-radius:16px}h1{font-size:28px;line-height:1.2}button{font:inherit;font-weight:600;cursor:pointer;background:#292524;color:white;border:0;border-radius:8px;padding:12px 20px}button:focus-visible{outline:3px solid #cc6d50;outline-offset:4px}</style><main><h1>Connect Familyshoot CLI</h1><p>Allow this CLI to read aggregate product statistics for 30 days. It cannot change product data or read customer photos.</p><form method="post">${fields}<button type="submit">Connect read-only CLI</button></form><p>Close this page to cancel.</p></main></html>`,
    {
      headers: {
        ...headers,
        "Content-Security-Policy": authorizationCsp(url.searchParams.get("redirect_uri")!),
      },
    },
  );
}
export async function POST(req: Request) {
  try {
    if (req.headers.get("origin") !== new URL(req.url).origin)
      throw new AgentError("FORBIDDEN", "Invalid request origin.", 403);
    const user = await getCurrentUser();
    if (!user || !hasAdminRole(user.role ?? null, user.banned ?? false))
      throw new AgentError("FORBIDDEN", "Admin access is required.", 403);
    const form = await req.formData();
    const p = new URLSearchParams();
    for (const key of ["redirect_uri", "code_challenge", "state"])
      p.set(key, String(form.get(key) ?? ""));
    return new Response(null, {
      status: 303,
      headers: { ...headers, Location: await createAuthorization(user.id, p) },
    });
  } catch (error) {
    return agentFailure(error);
  }
}
