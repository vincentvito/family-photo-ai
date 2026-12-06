import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import {
  challengeFor,
  createAuthorization,
  exchangeCode,
  requireAgent,
  validRedirect,
  hashSecret,
  revokeAgent,
} from "../src/lib/agent-access";
import { buildReport, queryReport, reportOptions } from "../src/lib/agent-reports";

test("agent access and aggregate reports use enforced permissions and correct cohorts", async () => {
  const pg = new PGlite();
  const dialect = new PgDialect();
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
  try {
    await pg.exec(
      `create schema familyphotoai; create table familyphotoai."user"(id text primary key,role text,banned boolean not null default false); insert into familyphotoai."user" values ('admin','user, admin',false),('normal','user',false);`,
    );
    await pg.exec(
      await readFile(new URL("../db/migrations/0019_agent_access.sql", import.meta.url), "utf8"),
    );
    const verifier = "a".repeat(43),
      redirect = "http://127.0.0.1:54321/callback";
    const params = new URLSearchParams({
      code_challenge: challengeFor(verifier),
      redirect_uri: redirect,
      state: "s".repeat(43),
    });
    await assert.rejects(createAuthorization("normal", params), /Admin access/);
    const callback = new URL(await createAuthorization("admin", params));
    const code = callback.searchParams.get("code")!;
    await assert.rejects(
      exchangeCode({ code, verifier: "b".repeat(43), redirect_uri: redirect }),
      /invalid or expired/,
    );
    const token = await exchangeCode({ code, verifier, redirect_uri: redirect });
    await assert.rejects(
      exchangeCode({ code, verifier, redirect_uri: redirect }),
      /invalid or expired/,
    );
    const request = new Request("https://familyshoot.com/api/agent/reports/usage", {
      headers: { authorization: `Bearer ${token.token}` },
    });
    assert.equal((await requireAgent(request)).user_id, "admin");
    const stored = await pg.query<{ token_hash: string }>(
      "select token_hash from familyphotoai.agent_tokens",
    );
    assert.equal(stored.rows[0].token_hash, hashSecret(token.token));
    await pg.exec(`update familyphotoai."user" set banned=true where id='admin'`);
    await assert.rejects(requireAgent(request), /admin access removed/);
    await pg.exec(`update familyphotoai."user" set banned=false,role='user' where id='admin'`);
    await assert.rejects(requireAgent(request), /admin access removed/);
    await revokeAgent(request);
    await pg.exec(`update familyphotoai."user" set role='admin' where id='admin'`);
    await assert.rejects(requireAgent(request), /admin access removed/);
    await pg.exec(
      `update familyphotoai.agent_tokens set revoked_at=null,expires_at=now()-interval '1 second'`,
    );
    await assert.rejects(requireAgent(request), /expired/);
    const expiredCallback = new URL(await createAuthorization("admin", params));
    await pg.exec(`update familyphotoai.agent_codes set expires_at=now()-interval '1 second'`);
    await assert.rejects(
      exchangeCode({
        code: expiredCallback.searchParams.get("code")!,
        verifier,
        redirect_uri: redirect,
      }),
      /expired/,
    );
    await assert.rejects(requireAgent(new Request(request.url)), /login/);
    await pg.exec(`create table familyphotoai.generations(id text,user_id text,theme_id text,model text,generation_method text,status text,free_preview boolean,created_at timestamp);
      alter table familyphotoai."user" add column created_at timestamp default '2026-11-01';
      create table familyphotoai.gift_codes(pack_id text,status text,created_at timestamp);
      create table familyphotoai.subscriptions(status text);
      create table familyphotoai.images(id text,generation_id text,theme_id text,art_style_id text,rating text,is_favorite boolean,parent_image_id text);
      create table familyphotoai.credit_transactions(id text,user_id text,pack_id text,status text,stripe_fulfillment_kind text,credits int,created_at timestamp);
      insert into familyphotoai.generations values ('g1','a','old','m','method','done',true,'2026-11-01'),('g2','b','old','m','method','done',true,'2026-11-29'),('g3','c','old','m','method','error',true,'2026-11-01'),('g4','a','old','m','method','done',false,'2026-11-10');
      insert into familyphotoai.images values ('i1','g1','actual',null,'down',false,null),('i2','g1','actual',null,null,false,null),('i3','g4','actual',null,'up',true,'i1');
      insert into familyphotoai.credit_transactions values ('t1','a','single','completed','checkout',1,'2026-11-02');`);
    const o = reportOptions(
      new URLSearchParams("days=30&type=free"),
      new Date("2026-12-01T00:00:00Z"),
    );
    const usage = (await queryReport("usage", o)) as Array<Record<string, number>>;
    assert.equal(usage[0].shoots_requested, 3);
    assert.equal(usage[0].shoots_completed, 2);
    assert.equal(usage[0].shoots_failed, 1);
    assert.equal(usage[0].images, 2);
    const styles = (await queryReport("styles", o)) as Array<Record<string, unknown>>;
    assert.equal(styles[0].dimension, "actual");
    assert.equal(styles[0].dislikeRate, 1);
    assert.equal(styles[0].ratingCoverage, 0.5);
    await pg.exec(`update familyphotoai.images set art_style_id='watercolor' where id='i2'`);
    const models = (await queryReport("feedback", { ...o, groupBy: "model" })) as Array<
      Record<string, unknown>
    >;
    assert.equal(models.length, 1, "Model groups combine art styles");
    assert.equal(models[0].images, 2);
    assert.equal(models[0].artStyleId, null);
    const catalog = (await queryReport("catalog", o)) as {
      offers: Array<{ id: string; billing: string; interval: string | null }>;
    };
    assert.equal(
      catalog.offers.find((offer) => offer.id === "familyshoot_pro_monthly")?.interval,
      "month",
    );
    assert.equal(catalog.offers[0].billing, "one-time");
    const funnel = (await queryReport("funnel", o)) as Array<Record<string, number>>;
    assert.equal(funnel[0].preview_users, 2);
    assert.equal(funnel[0].eligible_users, 1);
    assert.equal(funnel[0].converted_users, 1);
    assert.equal(funnel[0].immature_users, 1);
    const stats = (await queryReport("stats", o)) as {
      signups: Array<{ new_users: number }>;
      sales: { revenue: null; purchases: Array<{ transactions: number }> };
    };
    assert.equal(stats.signups[0].new_users, 2);
    assert.equal(stats.sales.revenue, null);
    assert.equal(stats.sales.purchases[0].transactions, 1);
    await assert.rejects(
      buildReport("sales", new URLSearchParams("type=free")),
      /does not support/,
    );
    await assert.rejects(
      buildReport("content-evidence", new URLSearchParams()),
      /requires --style/,
    );
  } finally {
    globalThis.__db = original;
    await pg.close();
  }
});

test("CLI authorization redirect and report filters reject unsafe values", () => {
  for (const value of [
    "https://evil.test/callback",
    "http://localhost:3333/callback",
    "http://127.0.0.1:3333/callback?token=x",
    "http://user@127.0.0.1:3333/callback",
    "http://127.0.0.1:80/callback",
  ])
    assert.equal(validRedirect(value), false);
  assert.equal(validRedirect("http://127.0.0.1:3333/callback"), true);
  for (const query of [
    "days=0",
    "days=366",
    "days=2.5",
    "days=1&days=2",
    "type=paid",
    "group-by=user",
    "sql=select",
    "style=x%27",
    "style=",
  ])
    assert.throws(() => reportOptions(new URLSearchParams(query)));
});
