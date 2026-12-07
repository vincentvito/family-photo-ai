import {
  checkOrigin,
  withMcpCors,
  formBody,
  oauthFailure,
  oauthJson,
  rateLimit,
  revokeOAuth,
} from "@/lib/mcp-oauth";
async function post(req: Request) {
  try {
    checkOrigin(req);
    await rateLimit("revoke", 120);
    await revokeOAuth(await formBody(req));
    return oauthJson({});
  } catch (error) {
    return oauthFailure(error);
  }
}

export const POST = withMcpCors(post, ["POST"]);
export const OPTIONS = POST;
