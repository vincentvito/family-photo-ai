-- Apply once before enabling the Familyshoot CLI. No customer data is changed.
CREATE TABLE IF NOT EXISTS familyphotoai.agent_codes (
  code_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES familyphotoai."user"(id) ON DELETE CASCADE,
  challenge text NOT NULL,
  redirect_uri text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS familyphotoai.agent_tokens (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES familyphotoai."user"(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_tokens_user_idx ON familyphotoai.agent_tokens(user_id);
CREATE INDEX IF NOT EXISTS agent_codes_expiry_idx ON familyphotoai.agent_codes(expires_at);
