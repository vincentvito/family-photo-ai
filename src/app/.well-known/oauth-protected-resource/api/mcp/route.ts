import { mcpOrigin, mcpResource, oauthJson, withMcpCors } from "@/lib/mcp-oauth";
function metadata() {
  return oauthJson({
    resource: mcpResource(),
    resource_name: "Familyshoot admin reports",
    authorization_servers: [mcpOrigin()],
    scopes_supported: ["stats:read"],
    bearer_methods_supported: ["header"],
  });
}

export const GET = withMcpCors(metadata, ["GET"]);
export const OPTIONS = GET;
