import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientInformationMixed,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { handleMcp } from "../src/lib/mcp-server";
import {
  allowedRedirect,
  authorizationRequest,
  authorizationCallback,
  redirectMatches,
  challengeResponse,
  checkOrigin,
  consentSignature,
  exchangeOAuth,
  formBody,
  issueCode,
  mcpResource,
  registerClient,
  requireMcp,
  revokeOAuth,
  verifyConsent,
} from "../src/lib/mcp-oauth";
import { authorizationCsp, challengeFor, hashSecret } from "../src/lib/agent-access";
import { GET as metadata } from "../src/app/.well-known/oauth-authorization-server/route";
import { GET as resourceMetadata } from "../src/app/.well-known/oauth-protected-resource/api/mcp/route";
import { POST as register } from "../src/app/oauth/register/route";
import { POST as token } from "../src/app/oauth/token/route";

for (const redirect of [
  "https://claude.ai/api/mcp/auth_callback",
  "https://chatgpt.com/connector_platform_oauth_redirect",
  "https://antigravity.google/oauth-callback",
  "https://antigravity.google.com/oauth/callback",
  "https://agent.example/oauth/callback",
  "http://127.0.0.1:53219/oauth/callback",
]) {
  test(`remote MCP completes SDK OAuth and tools for ${new URL(redirect).hostname}`, async () => {
    const previousOrigin = process.env.FAMILYSHOOT_MCP_ORIGIN;
    const previousSecret = process.env.BETTER_AUTH_SECRET;
    process.env.FAMILYSHOOT_MCP_ORIGIN = "https://familyshoot.com";
    process.env.BETTER_AUTH_SECRET = "test-secret-only-".repeat(4);
    const pg = new PGlite(),
      dialect = new PgDialect();
    const execute = async (query: SQL) => {
      const q = dialect.sqlToQuery(query);
      return (await pg.query(q.sql, q.params)).rows;
    };
    const fake = {
      execute,
      transaction: async <T>(fn: (tx: { execute: typeof execute }) => Promise<T>) =>
        pg.transaction(async (tx) =>
          fn({
            execute: async (query) => {
              const q = dialect.sqlToQuery(query);
              return (await tx.query(q.sql, q.params)).rows;
            },
          }),
        ),
    };
    const original = globalThis.__db;
    globalThis.__db = fake as unknown as typeof globalThis.__db;
    let client: Client | undefined;
    try {
      await pg.exec(
        `create schema familyphotoai; create table familyphotoai."user" (id text primary key, role text, banned boolean not null default false); insert into familyphotoai."user" values ('admin','user, admin',false),('normal','user',false);`,
      );
      await pg.exec(
        await readFile(new URL("../db/migrations/0020_remote_mcp.sql", import.meta.url), "utf8"),
      );
      const seen: string[] = [];
      const routedFetch: typeof fetch = async (input, init) => {
        const req = new Request(input, init);
        const path = new URL(req.url).pathname;
        seen.push(`${req.method} ${path}`);
        if (path === "/.well-known/oauth-authorization-server") return metadata(req);
        if (path.startsWith("/.well-known/oauth-protected-resource")) return resourceMetadata(req);
        if (path === "/oauth/register") return register(req);
        if (path === "/oauth/token") return token(req);
        if (path === "/api/mcp") return handleMcp(req);
        return new Response(null, { status: 404 });
      };
      let info: OAuthClientInformationMixed | undefined,
        tokens: OAuthTokens | undefined,
        verifier = "",
        authorization: URL | undefined;
      const provider: OAuthClientProvider = {
        redirectUrl: redirect,
        clientMetadata: {
          redirect_uris: [redirect],
          client_name: "SDK test",
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          scope: "stats:read offline_access",
        },
        state: () => "test-state",
        clientInformation: () => info,
        saveClientInformation: (v) => {
          info = v;
        },
        tokens: () => tokens,
        saveTokens: (v) => {
          tokens = v;
        },
        redirectToAuthorization: (url) => {
          authorization = url;
        },
        saveCodeVerifier: (value) => {
          verifier = value;
        },
        codeVerifier: () => verifier,
      };
      const challenge = await handleMcp(new Request(mcpResource(), { method: "POST" }));
      assert.equal(challenge.status, 401);
      assert.match(
        challenge.headers.get("www-authenticate")!,
        /resource_metadata=.*oauth-protected-resource/,
      );
      assert.equal((await handleMcp(new Request(mcpResource()))).status, 401);
      assert.equal(
        (
          await handleMcp(
            new Request(mcpResource(), { headers: { origin: "https://evil.example" } }),
          )
        ).status,
        403,
      );
      assert.equal(
        await auth(provider, {
          serverUrl: mcpResource(),
          fetchFn: routedFetch,
          scope: "stats:read offline_access",
        }),
        "REDIRECT",
      );
      assert.ok(authorization);
      assert.ok(info);
      assert.equal(authorization.searchParams.get("resource"), mcpResource());
      assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
      await assert.rejects(issueCode("normal", authorization.searchParams), /Only active/);
      const callback = new URL(await issueCode("admin", authorization.searchParams));
      assert.equal(callback.origin, new URL(redirect).origin);
      assert.equal(callback.searchParams.get("iss"), "https://familyshoot.com");
      assert.equal(callback.searchParams.get("state"), "test-state");
      const exchange = new URLSearchParams({
        grant_type: "authorization_code",
        client_id: info.client_id,
        code: callback.searchParams.get("code")!,
        code_verifier: verifier,
        redirect_uri: String(provider.redirectUrl),
        resource: mcpResource(),
      });
      for (const [key, value] of [
        ["client_id", "another-client"],
        ["code_verifier", "z".repeat(43)],
        ["redirect_uri", "http://localhost:9999/callback"],
        ["resource", "https://another.example/mcp"],
      ]) {
        const wrong = new URLSearchParams(exchange);
        wrong.set(key, value);
        await assert.rejects(exchangeOAuth(wrong));
      }
      assert.equal(
        await auth(provider, {
          serverUrl: mcpResource(),
          authorizationCode: callback.searchParams.get("code")!,
          fetchFn: routedFetch,
        }),
        "AUTHORIZED",
      );
      assert.ok(tokens?.refresh_token);
      await assert.rejects(
        exchangeOAuth(
          new URLSearchParams({
            grant_type: "authorization_code",
            client_id: info.client_id,
            code: callback.searchParams.get("code")!,
            code_verifier: verifier,
            redirect_uri: String(provider.redirectUrl),
          }),
        ),
        /expired, was used/,
      );
      client = new Client({ name: "test-agent", version: "1" });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(mcpResource()), {
          fetch: routedFetch,
          authProvider: provider,
        }),
      );
      const list = await client.listTools();
      assert.equal(list.tools.length, 9);
      assert.ok(
        list.tools.every(
          (t) => t.annotations?.readOnlyHint === true && t.annotations.destructiveHint === false,
        ),
      );
      const result = await client.callTool({
        name: "get_product_catalog",
        arguments: { limit: 2, offset: 0 },
      });
      assert.equal(result.isError, undefined);
      const content = result.structuredContent as {
        data: { themes: unknown[] };
        pagination: { current: { themes: { nextOffset: number } } };
      };
      assert.equal(content.data.themes.length, 2);
      assert.equal(content.pagination.current.themes.nextOffset, 2);
      assert.equal(
        (await client.callTool({ name: "get_product_catalog", arguments: { limit: 101 } })).isError,
        true,
      );
      assert.equal(
        (await client.callTool({ name: "get_product_catalog", arguments: { days: 10 } })).isError,
        true,
      );
      const oldRefresh = tokens!.refresh_token!,
        oldAccess = tokens!.access_token;
      await pg.query(
        `update familyphotoai.mcp_tokens set access_expires_at=now()-interval '1 second' where access_hash=$1`,
        [hashSecret(oldAccess)],
      );
      await client.listTools(); // SDK reacts to 401 and refreshes automatically.
      assert.notEqual(tokens!.access_token, oldAccess);
      assert.notEqual(tokens!.refresh_token, oldRefresh);
      const reordered = await exchangeOAuth(
        new URLSearchParams({
          grant_type: "refresh_token",
          client_id: info.client_id,
          refresh_token: tokens!.refresh_token!,
          scope: "stats:read offline_access",
        }),
      );
      tokens = reordered;
      assert.ok(seen.includes("POST /oauth/register"));
      assert.ok(seen.includes("POST /oauth/token"));
      await assert.rejects(
        exchangeOAuth(
          new URLSearchParams({
            grant_type: "refresh_token",
            client_id: info.client_id,
            refresh_token: oldRefresh,
          }),
        ),
        /reused/,
      );
      await assert.rejects(
        requireMcp(
          new Request(mcpResource(), {
            headers: { authorization: `Bearer ${tokens!.access_token}` },
          }),
        ),
        /removed/,
      );
      // A new connection has its own grant. Live role and ban changes block it.
      const cb = new URL(await issueCode("admin", authorization.searchParams));
      const fresh = await exchangeOAuth(
        new URLSearchParams({
          grant_type: "authorization_code",
          client_id: info.client_id,
          code: cb.searchParams.get("code")!,
          code_verifier: verifier,
          redirect_uri: String(provider.redirectUrl),
          resource: mcpResource(),
        }),
      );
      const request = new Request(mcpResource(), {
        headers: { authorization: `Bearer ${fresh.access_token}` },
      });
      await pg.exec(`update familyphotoai."user" set role='user' where id='admin'`);
      await assert.rejects(requireMcp(request), /removed/);
      await pg.exec(`update familyphotoai."user" set role='admin',banned=true where id='admin'`);
      await assert.rejects(requireMcp(request), /removed/);
      await pg.exec(`update familyphotoai."user" set banned=false where id='admin'`);
      await revokeOAuth(
        new URLSearchParams({ client_id: info.client_id, token: fresh.refresh_token! }),
      );
      await assert.rejects(requireMcp(request), /removed/);
      assert.equal(
        (
          await handleMcp(
            new Request(mcpResource(), {
              headers: { authorization: `Bearer fs_${"a".repeat(43)}` },
            }),
          )
        ).status,
        401,
      );
    } finally {
      await client?.close();
      globalThis.__db = original;
      await pg.close();
      if (previousOrigin === undefined) delete process.env.FAMILYSHOOT_MCP_ORIGIN;
      else process.env.FAMILYSHOOT_MCP_ORIGIN = previousOrigin;
      if (previousSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
      else process.env.BETTER_AUTH_SECRET = previousSecret;
    }
  });
}

for (const browserOrigin of [
  "https://claude.ai",
  "https://chatgpt.com",
  "https://antigravity.google",
  "https://antigravity.google.com",
]) {
  test(`browser MCP clients from ${browserOrigin} can discover and authenticate`, async () => {
    const previousOrigin = process.env.FAMILYSHOOT_MCP_ORIGIN;
    process.env.FAMILYSHOOT_MCP_ORIGIN = "https://familyshoot.com";
    try {
      for (const [path, handler, method] of [
        ["/.well-known/oauth-authorization-server", metadata, "GET"],
        ["/.well-known/oauth-protected-resource/api/mcp", resourceMetadata, "GET"],
        ["/oauth/register", register, "POST"],
        ["/oauth/token", token, "POST"],
        ["/api/mcp", handleMcp, "POST"],
      ] as const) {
        const response = await handler(
          new Request(`https://familyshoot.com${path}`, {
            method: "OPTIONS",
            headers: {
              origin: browserOrigin,
              "access-control-request-method": method,
              "access-control-request-headers": "authorization,content-type,mcp-protocol-version",
            },
          }),
        );
        assert.equal(response.status, 204);
        assert.equal(response.headers.get("access-control-allow-origin"), browserOrigin);
        assert.equal(response.headers.get("access-control-allow-credentials"), null);
        const denied = await handler(
          new Request(`https://familyshoot.com${path}`, {
            method: "OPTIONS",
            headers: { origin: "https://evil.example", "access-control-request-method": method },
          }),
        );
        assert.equal(denied.status, 403);
        assert.equal(denied.headers.get("access-control-allow-origin"), null);
      }
      const challenge = await handleMcp(
        new Request(mcpResource(), { method: "POST", headers: { origin: browserOrigin } }),
      );
      assert.equal(challenge.status, 401);
      assert.equal(challenge.headers.get("access-control-allow-origin"), browserOrigin);
      assert.match(challenge.headers.get("access-control-expose-headers")!, /WWW-Authenticate/);
      const discovery = await metadata(
        new Request("https://familyshoot.com/.well-known/oauth-authorization-server", {
          headers: { origin: browserOrigin },
        }),
      );
      assert.equal(discovery.status, 200);
      assert.equal(discovery.headers.get("access-control-allow-origin"), browserOrigin);
      const invalidHeader = await handleMcp(
        new Request(mcpResource(), {
          method: "OPTIONS",
          headers: {
            origin: browserOrigin,
            "access-control-request-method": "POST",
            "access-control-request-headers": "x-untrusted-header",
          },
        }),
      );
      assert.equal(invalidHeader.status, 403);
    } finally {
      if (previousOrigin === undefined) delete process.env.FAMILYSHOOT_MCP_ORIGIN;
      else process.env.FAMILYSHOOT_MCP_ORIGIN = previousOrigin;
    }
  });
}

test("consent CSP permits only the validated callback origin after form submission", () => {
  assert.match(
    authorizationCsp("https://claude.ai/api/mcp/auth_callback"),
    /form-action 'self' https:\/\/claude.ai;/,
  );
  assert.match(
    authorizationCsp("http://127.0.0.1:53218/callback"),
    /form-action 'self' http:\/\/127.0.0.1:53218;/,
  );
  assert.ok(!authorizationCsp("https://claude.ai/api/mcp/auth_callback").includes("*"));
  assert.throws(() => authorizationCsp("javascript:alert(1)"), /Invalid callback/);
});

test("remote OAuth rejects unsafe redirects, CSRF, duplicate form fields and privilege escalation", async () => {
  const previousOrigin = process.env.FAMILYSHOOT_MCP_ORIGIN,
    previousSecret = process.env.BETTER_AUTH_SECRET;
  process.env.FAMILYSHOOT_MCP_ORIGIN = "https://familyshoot.com";
  process.env.BETTER_AUTH_SECRET = "a".repeat(40);
  const pg = new PGlite(),
    dialect = new PgDialect(),
    original = globalThis.__db;
  globalThis.__db = {
    execute: async (query: SQL) => {
      const q = dialect.sqlToQuery(query);
      return (await pg.query(q.sql, q.params)).rows;
    },
  } as unknown as typeof globalThis.__db;
  try {
    await pg.exec(
      `create schema familyphotoai; create table familyphotoai."user" (id text primary key,role text,banned boolean);`,
    );
    await pg.exec(
      await readFile(new URL("../db/migrations/0020_remote_mcp.sql", import.meta.url), "utf8"),
    );
    for (const url of [
      "http://evil.example/callback",
      "https://*.example/callback",
      "javascript:alert(1)",
      "https://agent.example/callback\\evil",
      " https://agent.example/callback",
      "http://169.254.169.254/callback",
      "http://user@127.0.0.1:5/callback",
      "https://claude.ai/api/mcp/auth_callback#token",
      "https://agent.example/callback#",
      "http://127.0.0.1/callback#",
      "http://[::1]:53219/oauth/callback",
      "https://[::1]:53219/oauth/callback",
    ])
      assert.equal(allowedRedirect(url), false);
    const client = await registerClient({
      redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"],
      token_endpoint_auth_method: "none",
    });
    const p = new URLSearchParams({
      client_id: client.client_id,
      redirect_uri: "http://localhost:3333/callback",
      response_type: "code",
      code_challenge_method: "S256",
      code_challenge: challengeFor("a".repeat(43)),
      state: "s",
      resource: mcpResource(),
      scope: "stats:read offline_access",
    });
    assert.equal((await authorizationRequest(p)).redirect, "http://localhost:3333/callback");
    p.set("scope", "stats:write");
    await assert.rejects(authorizationRequest(p), /read-only/);
    p.set("scope", "stats:read");
    p.set("resource", "https://evil.example/mcp");
    await assert.rejects(authorizationRequest(p), /resource/);
    const expires = String(Date.now() + 60000),
      signature = consentSignature("admin", "query", expires);
    verifyConsent("admin", "query", expires, signature);
    assert.throws(() => verifyConsent("other", "query", expires, signature), /Consent expired/);
    assert.throws(() => verifyConsent("admin", "changed", expires, signature), /Consent expired/);
    assert.throws(() => checkOrigin(new Request(mcpResource()), true), /origin/);
    // Allowing hosted clients for bearer/CORS requests must not allow their
    // cross-site form submissions, or opaque origins, to approve a connection.
    for (const origin of [
      "null",
      "https://chatgpt.com",
      "https://claude.ai",
      "https://evil.example",
    ]) {
      assert.throws(
        () => checkOrigin(new Request(mcpResource(), { headers: { origin } }), true),
        /origin/,
      );
    }
    assert.doesNotThrow(() =>
      checkOrigin(
        new Request(mcpResource(), {
          headers: { origin: "https://familyshoot.com" },
        }),
        true,
      ),
    );
    await assert.rejects(
      formBody(
        new Request(mcpResource(), {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: "code=a&code=b",
        }),
      ),
      /Repeated/,
    );
    await assert.rejects(
      formBody(
        new Request(mcpResource(), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
      ),
      /form-urlencoded/,
    );
    assert.equal(challengeResponse().status, 401);
  } finally {
    globalThis.__db = original;
    await pg.close();
    if (previousOrigin === undefined) delete process.env.FAMILYSHOOT_MCP_ORIGIN;
    else process.env.FAMILYSHOOT_MCP_ORIGIN = previousOrigin;
    if (previousSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = previousSecret;
  }
});

test("OAuth discovery and denial identify the issuer for ChatGPT stable callbacks", async () => {
  const previous = process.env.FAMILYSHOOT_MCP_ORIGIN;
  process.env.FAMILYSHOOT_MCP_ORIGIN = "https://familyshoot.com";
  try {
    const response = await metadata(
      new Request("https://familyshoot.com/.well-known/oauth-authorization-server"),
    );
    const info = await response.json();
    assert.equal(info.authorization_response_iss_parameter_supported, true);
    const denied = new URL(
      authorizationCallback(
        "https://chatgpt.com/connector_platform_oauth_redirect",
        "original-state",
        { error: "access_denied" },
      ),
    );
    assert.equal(denied.searchParams.get("iss"), info.issuer);
    assert.equal(denied.searchParams.get("error"), "access_denied");
    assert.equal(denied.searchParams.get("state"), "original-state");
    assert.equal(denied.searchParams.has("code"), false);
  } finally {
    if (previous === undefined) delete process.env.FAMILYSHOOT_MCP_ORIGIN;
    else process.env.FAMILYSHOOT_MCP_ORIGIN = previous;
  }
});

test("dynamic clients use exact HTTPS redirects and preserve native callback paths", () => {
  const registered = "https://agent.example/oauth/callback?source=desktop";
  assert.equal(allowedRedirect(registered), true);
  assert.equal(redirectMatches(registered, registered), true);
  for (const wrong of [
    "https://agent.example.evil.test/oauth/callback?source=desktop",
    "https://agent.example/oauth/other?source=desktop",
    "https://agent.example/oauth/callback?source=other",
    "https://agent.example:8443/oauth/callback?source=desktop",
  ])
    assert.equal(redirectMatches(registered, wrong), false);
  assert.equal(
    redirectMatches(
      "http://127.0.0.1/oauth/callback?source=desktop",
      "http://127.0.0.1:53219/oauth/callback?source=desktop",
    ),
    true,
  );
  assert.equal(
    redirectMatches("http://127.0.0.1/oauth/callback", "http://127.0.0.1:53219/other"),
    false,
  );
  assert.equal(
    redirectMatches(
      "http://127.0.0.1/oauth/callback?source=desktop",
      "http://127.0.0.1:53219/oauth/callback?source=other",
    ),
    false,
  );
  assert.equal(
    redirectMatches("http://127.0.0.1/oauth/callback", "http://localhost:53219/oauth/callback"),
    false,
  );
  for (const wrong of [
    "http://127.0.0.1:53219/other/../oauth/callback",
    "http://127.0.0.1:53219/other/%2e%2e/oauth/callback",
    "http://127.1:53219/oauth/callback",
  ]) {
    assert.equal(redirectMatches("http://127.0.0.1/oauth/callback", wrong), false);
  }
  assert.equal(
    redirectMatches("http://[::1]/oauth/callback", "http://[::1]:53219/oauth/callback"),
    false,
  );
});
