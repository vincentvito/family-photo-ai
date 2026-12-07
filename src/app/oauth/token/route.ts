import {
  checkOrigin,
  withMcpCors,
  exchangeOAuth,
  formBody,
  OAuthError,
  oauthFailure,
  oauthJson,
  rateLimit,
} from "@/lib/mcp-oauth";
async function post(req: Request) {
  try {
    checkOrigin(req);
    await rateLimit("token", 120);
    if (req.headers.has("authorization"))
      throw new OAuthError("invalid_client", "Use a public client with PKCE.");
    return oauthJson(await exchangeOAuth(await formBody(req)));
  } catch (error) {
    return oauthFailure(error);
  }
}

export const POST = withMcpCors(post, ["POST"]);
export const OPTIONS = POST;
