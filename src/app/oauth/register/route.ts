import {
  checkOrigin,
  withMcpCors,
  OAuthError,
  oauthFailure,
  oauthJson,
  rateLimit,
  readBody,
  registerClient,
} from "@/lib/mcp-oauth";
async function post(req: Request) {
  try {
    checkOrigin(req);
    await rateLimit("register", 30);
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      throw new OAuthError("invalid_request", "Use application/json.", 415);
    let input: unknown;
    try {
      input = JSON.parse(await readBody(req));
    } catch (error) {
      if (error instanceof OAuthError) throw error;
      throw new OAuthError("invalid_client_metadata", "Invalid JSON.");
    }
    return oauthJson(await registerClient(input), 201);
  } catch (error) {
    return oauthFailure(error);
  }
}

export const POST = withMcpCors(post, ["POST"]);
export const OPTIONS = POST;
