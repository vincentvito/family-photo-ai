-- Remote MCP OAuth state. Separate from local CLI credentials.
CREATE TABLE IF NOT EXISTS familyphotoai.mcp_clients (
  id text PRIMARY KEY, name text NOT NULL, redirect_uris text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS familyphotoai.mcp_codes (
  code_hash text PRIMARY KEY, user_id text NOT NULL REFERENCES familyphotoai."user"(id) ON DELETE CASCADE,
  client_id text NOT NULL REFERENCES familyphotoai.mcp_clients(id) ON DELETE CASCADE,
  redirect_uri text NOT NULL, challenge text NOT NULL, resource text NOT NULL, scope text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS familyphotoai.mcp_grants (
  id text PRIMARY KEY, user_id text NOT NULL REFERENCES familyphotoai."user"(id) ON DELETE CASCADE,
  client_id text NOT NULL REFERENCES familyphotoai.mcp_clients(id) ON DELETE CASCADE,
  resource text NOT NULL, scope text NOT NULL, expires_at timestamptz NOT NULL,
  revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mcp_grants_user_idx ON familyphotoai.mcp_grants(user_id);
CREATE TABLE IF NOT EXISTS familyphotoai.mcp_tokens (
  access_hash text PRIMARY KEY, refresh_hash text UNIQUE,
  grant_id text NOT NULL REFERENCES familyphotoai.mcp_grants(id) ON DELETE CASCADE,
  access_expires_at timestamptz NOT NULL, refresh_used_at timestamptz
);
CREATE INDEX IF NOT EXISTS mcp_tokens_grant_idx ON familyphotoai.mcp_tokens(grant_id);
CREATE TABLE IF NOT EXISTS familyphotoai.mcp_rate_limits (
  key text PRIMARY KEY, window_start timestamptz NOT NULL, requests integer NOT NULL
);
