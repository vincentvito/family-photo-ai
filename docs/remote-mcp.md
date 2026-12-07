# Familyshoot remote MCP

Familyshoot provides a private, read-only remote connector for active admins. The server runs with the app. Neither admin needs Node.js, the Familyshoot CLI, an npm account, or a local MCP process to use it from a hosted MCP client.

## Connect from your Mac or another computer

After the migration and app deployment are complete:

1. Add a custom connector in Claude with this exact URL: `https://familyshoot.com/api/mcp`.
2. Leave OAuth client ID and secret empty. The client registers automatically.
3. Select Connect and sign in with your existing Familyshoot admin account.
4. Check the app name and destination shown on the consent page. Select **Connect read-only reports**.
5. Enable the connector in a conversation. Ask, for example, “How many free previews did we generate in the last 30 days?”

No npm publication is required. Regular users and banned admins cannot authorize the connector. Removing the admin role blocks the next request and refresh.

Manage and revoke your connections at `https://familyshoot.com/admin/connectors`. Revocation blocks both access tokens and refresh tokens. Disconnecting the client UI alone is not guaranteed to revoke server credentials; use this page when removing access. CLI credentials remain separate.

The Claude hosted callback and Claude Code loopback callbacks work by default. Other MCP apps can use the same protocol, but their exact HTTPS callback URLs must first be listed in `FAMILYSHOOT_MCP_REDIRECT_URIS`. Do not add wildcard destinations. This is a custom connector for two admins, not a public directory listing.

## Tools

| Tool | Evidence |
| --- | --- |
| `get_product_stats` | Signups, shoot usage, purchases, and preview conversion |
| `get_generation_usage` | Free-preview or credit-funded shoot outcomes and image counts |
| `get_sales_counts` | Purchases, gifts, current refunds and subscription states |
| `get_style_quality` | Style use, favorites, sample sizes and rating coverage |
| `get_image_feedback` | Aggregate ratings by style, model or method |
| `get_preview_conversion` | Mature conversion cohorts and immature users |
| `get_product_catalog` | Public style descriptions and current offers |
| `get_content_opportunities` | Suggested topics with measured evidence |
| `get_content_evidence` | Evidence for one style |

The tools use the same report service as the CLI. They retain definitions, periods, sample sizes and data gaps. All have `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, and `openWorldHint: false`. There are no arbitrary SQL tools or product mutation tools.

List tools support `limit` (1–100, default 50) and `offset` where their schema advertises them. Responses include total counts and the next offset. The current and comparison periods have separate page metadata. Catalog themes and art styles have separate page metadata. JSON results larger than 60,000 characters are rejected with a useful error, rather than silently truncated; the protocol sends both text and structured content within Claude's approximate 150,000-character result limit.

Actual revenue, complete cost and latency data, downloads and traffic attribution remain unavailable. Preview conversion uses request time, not completion time. Current ratings and refunds can change historical results. Product use does not prove search demand. Customer text, identities and photos are not returned.

## Deploy

1. Install dependencies with the repository lockfile. The server uses the official `@modelcontextprotocol/sdk`; the CLI still has no runtime dependencies.
2. Apply `db/migrations/0019_agent_access.sql` if the CLI migration is not installed, then apply `db/migrations/0020_remote_mcp.sql` through your normal migration process. The MCP tables are separate from CLI tables.
3. Set `FAMILYSHOOT_MCP_ORIGIN=https://familyshoot.com`. This is the public canonical origin, without a path. It must agree with the existing Better Auth origin. The fallback is `BETTER_AUTH_URL`, then `NEXT_PUBLIC_APP_URL`, then `https://familyshoot.com`. Request Host or forwarded headers never set the issuer or token audience.
4. Deploy the app. The public MCP, discovery, registration and token routes must be reachable from the client without an extra deployment login. They still enforce Familyshoot OAuth. Metadata and registration are public; tools are not.
5. Complete the custom-connector login and a real tool call as each admin.

Existing `DATABASE_URL` and `BETTER_AUTH_SECRET` are required. The latter signs the user-bound consent form. No new OAuth client secret is needed. Public clients must use S256 PKCE.

Optional environment variables:

- `FAMILYSHOOT_MCP_REDIRECT_URIS`: comma-separated exact HTTPS callbacks for additional MCP clients. The Claude callback is always allowed. No remote metadata is fetched.
- `FAMILYSHOOT_MCP_ALLOWED_ORIGINS`: comma-separated exact origins for browser-based MCP clients such as a local Inspector. The canonical app origin and `https://claude.ai` are allowed by default. Discovery, registration, token, revocation and MCP routes support preflight and expose the authentication challenge to allowed origins. Cookie credentials are not enabled; MCP requests use bearer tokens. Requests without Origin work for server-to-server clients. Unknown Origin values are rejected. Browser consent POSTs require the app origin specifically.

For local tests, set the MCP and Better Auth origins to the same `http://localhost:3010` value. HTTP loopback origins are allowed only outside production. A real hosted Claude client cannot reach localhost; use a properly configured HTTPS preview or tunnel and its matching auth origin for that test. No tunnel is opened automatically.

## Protocol and authentication

- Streamable HTTP at `/api/mcp`, official SDK, Node runtime, stateless JSON responses. No process-local sessions, SSE subscriptions, or legacy SSE transport. Authorized GET and DELETE receive 405. Unauthenticated requests receive 401 before protocol handling.
- Resource metadata at `/.well-known/oauth-protected-resource/api/mcp` and the root fallback; issuer metadata at `/.well-known/oauth-authorization-server`.
- OAuth endpoints: `/oauth/register`, `/oauth/authorize`, `/oauth/token`, `/oauth/revoke`.
- Dynamic registration accepts JSON and issues public clients (`token_endpoint_auth_method=none`). Equivalent registrations reuse a client ID. Names are untrusted labels and do not grant authority. Redirects are limited to the hosted Claude callback, loopback `/callback`, or the explicit configured list.
- Authorization requires an existing active admin session, explicit consent, same-origin POST and a signed ten-minute form tied to the admin and full request. The page shows the destination host and warns about local callbacks. Its form policy permits the validated callback origin so Chrome and Safari can complete the redirect after approval.
- Codes expire after two minutes, are stored as hashes, and are consumed atomically. Client, redirect, resource, and S256 verifier must match. Loopback ports may vary at authorization; the exact selected URI is bound to the code exchange.
- Access tokens expire after one hour. `offline_access` grants a refresh token; each refresh rotates it. A reused refresh token revokes its whole grant. Grant lifetime is at most 30 days, then browser sign-in is required again. Parallel or replayed refresh can revoke the connection; clients must serialize refresh.
- Access and refresh tokens are hashed in the database, never returned in URLs, and bound to the registered client and canonical MCP resource. CLI tokens cannot authorize MCP, and MCP tokens cannot authorize the CLI API or existing admin mutations.
- Live admin and ban checks run at consent, code exchange, refresh and every MCP request. The public revocation endpoint allows a holder to revoke a token even after losing admin access.
- OAuth code and refresh exchanges require form-urlencoded bodies; invalid refresh returns `invalid_grant`. Token responses use no-store headers.
- Durable rate ceilings per minute: registration 30, authorization 120, consent 60, token/revocation 120 each, MCP calls 120 per admin. These are intentionally small for a two-admin service. Requests are size bounded (OAuth 16 KiB, MCP 64 KiB). These limits do not replace platform DDoS controls.

Expired codes are removed at authorization. Keep refresh-token history until its grant expires so replay detection works. Operations may periodically delete expired or revoked grants and unreferenced client registrations; cascading foreign keys remove token history. Do not delete live token history to save space.

## Verification and limits

`tests/remote-mcp.test.ts` uses the official SDK OAuth client and Streamable HTTP client with PGlite. It checks discovery, registration, PKCE, tool listing/calls, pagination, expiry-triggered refresh, replay revocation, role/ban changes, redirect restrictions, CSRF signatures and invalid inputs. The consent step is simulated with an admin fixture; this is not proof of a completed live browser or Claude login.

Before production use, follow the [Claude connector testing guide](https://claude.com/docs/connectors/building/testing): validate with MCP Inspector, connect as a custom connector, check the listed tool permissions, and make a real call. Test reconnect, revocation and removal of admin access. Actual Claude sign-in requires a deployed endpoint and an admin session; it is a release check, not an automated test claim.

References used for this implementation:

- [Claude MCP guide](https://claude.com/docs/connectors/building/mcp)
- [Claude server requirements](https://claude.com/docs/connectors/building/index)
- [Claude OAuth requirements](https://claude.com/docs/connectors/building/authentication)
- [MCP authorization specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- [MCP transport specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
