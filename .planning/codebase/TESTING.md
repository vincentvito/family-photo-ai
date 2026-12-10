---
last_mapped_commit: 2a9357d252550e3db642c78ebf62180f02d1066f
last_mapped_at: 2026-12-10
---
# Testing Patterns

**Analysis Date:** 2026-12-10

## Test Framework

**Runner:**
- Node.js built-in test runner (`node:test`) executed with TypeScript support via `tsx` (`tsx` `^4.23.15` on Node `>=24.22.1 <25`).
- Config: None (configured directly via the npm script in `package.json`).

**Assertion Library:**
- Node.js built-in strict assertions (`import assert from "node:assert/strict";`).

**DOM & Component Testing:**
- `jsdom` (`^30.1.3`) for browser DOM emulation.
- `@testing-library/react` (`^16.3.3`) for rendering and interacting with React client components (`render`, `fireEvent`, `waitFor`, `cleanup`).

**Database Integration Testing:**
- `@electric-sql/pglite` (`^0.5.17`) with `drizzle-orm/pglite` for fast in-memory PostgreSQL integration tests.
- `postgres` (`^3.4.10`) for opt-in real PostgreSQL recovery tests (`tests/generation-recovery-db.test.ts`).

**Run Commands:**
```bash
npm test                                                      # Run all tests (node --import tsx --test tests/*.test.ts)
node --import tsx --test tests/checkout-flow.test.ts          # Run a single test file
node --import tsx --test --watch tests/checkout-flow.test.ts  # Watch mode for a single file
node --import tsx --test --experimental-test-coverage tests/*.test.ts  # Coverage report via Node's built-in coverage
```

## Test File Organization

**Location:**
- All test files live in a single flat top-level directory: `tests/` (41 test files, ~6,279 lines total). Tests are not co-located under `src/`.

**Naming:**
- Use `kebab-case` matching the feature or module under test with a `.test.ts` suffix (`tests/checkout-flow.test.ts`, `tests/openai-jobs.test.ts`, `tests/vibe-plan.test.ts`, `tests/translation-messages.test.ts`).

**Structure:**
```
tests/
├── admin-model-picker.test.ts        # Feature / UI & config tests
├── agent-api.test.ts                 # PGlite-backed API tests
├── agent-cli.test.ts                 # Subprocess CLI tests
├── checkout-flow.test.ts             # JSDOM + Testing Library component tests
├── generation-recovery-db.test.ts    # Opt-in real Postgres integration test
├── openai-images.test.ts             # Dependency-injected unit tests
├── openai-jobs.test.ts               # PGlite + Drizzle job queue integration tests
├── prompts.test.ts                   # Exhaustive prompt builder unit tests
├── remote-mcp.test.ts                # PGlite-backed MCP OAuth & tool tests
├── translation-messages.test.ts      # Static JSON/locale parity checks
└── vibe-plan.test.ts                 # Pure logic unit tests
```

## Test Structure

**Suite Organization:**
- Use top-level `test("descriptive sentence", ...)` calls directly rather than nested `describe()` blocks.
- Keep each `test()` focused on a specific behavioral invariant or regression scenario.
- Use `t.after(...)` (from the `node:test` context parameter `t`) for per-test cleanup of environment variables, mocks, and DB connections, or `beforeEach` / `afterEach` for JSDOM setup/teardown.

```typescript
// Pure unit test pattern from tests/vibe-plan.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { buildVibeSelectionPlan } from "../src/lib/vibe-selection-plan";

const catalog = [
  { id: "beach", name: "Beach" },
  { id: "cabin", name: "Cabin" },
  { id: "studio", name: "Studio" },
  { id: "storybook", name: "Storybook" },
  { id: "noir", name: "Noir" },
];

test("two selected vibes are filled with two deterministic recommendations", () => {
  const plan = buildVibeSelectionPlan(["cabin", "beach"], catalog);

  assert.deepEqual(
    plan.map((slot) => slot.themeId),
    ["cabin", "beach", "studio", "storybook"],
  );
  assert.deepEqual(
    plan.map((slot) => slot.source),
    ["selected", "selected", "auto", "auto"],
  );
});
```

**Patterns:**
- **DOM Setup/Teardown (`tests/checkout-flow.test.ts`, `tests/prompt-examples.test.ts`):** Create a fresh `JSDOM` instance in `beforeEach`, attach `window`, `document`, `navigator`, `HTMLElement`, and `Node` onto `globalThis`, and call `cleanup()`, restore `globalThis.fetch`, and `dom.window.close()` in `afterEach`.
- **Conditional Skipping:** Use `{ skip: !condition }` on `test(...)` for platform-specific or external-DB tests (e.g., `{ skip: !testUrl }` in `tests/generation-recovery-db.test.ts`, `{ skip: process.platform !== "win32" }` in `tests/agent-cli.test.ts`).
- **Assertions:** Use `assert.equal`, `assert.deepEqual`, `assert.ok`, `assert.match`, `assert.throws`, and `await assert.rejects` from `node:assert/strict`.

## Mocking

**Framework:** Dependency injection (preferred), manual `globalThis` stubbing, and Node's built-in `t.mock.method` (from `node:test`). No third-party mocking library (Sinon/Vitest/Jest) is installed.

**Patterns:**

1. **Dependency Injection (Preferred for services & providers):**
```typescript
// Pattern from tests/openai-images.test.ts
const result = await generateOpenAIImage(
  { ...input, model },
  {
    readImage: async (key) => {
      reads.push(key);
      return Buffer.from(key);
    },
    fetch: async (url, options) => {
      assert.equal(url, "https://api.openai.com/v1/images/edits");
      return Response.json(
        { data: [{ b64_json: Buffer.from("result").toString("base64") }] },
        { headers: { "x-request-id": "request-1" } },
      );
    },
  },
);
```

2. **In-Memory PostgreSQL via `globalThis.__db` + PGlite:**
```typescript
// Pattern from tests/openai-jobs.test.ts
const pg = new PGlite();
const previous = globalThis.__db;
globalThis.__db = drizzle(pg, { schema }) as unknown as NonNullable<typeof globalThis.__db>;
try {
  await pg.exec(`create schema familyphotoai; ...`);
  await pg.exec(
    await readFile(new URL("../db/migrations/0018_openai_image_jobs.sql", import.meta.url), "utf8"),
  );
  // Run real Drizzle queries against PGlite
} finally {
  globalThis.__db = previous;
  await pg.close();
}
```

3. **Method Spying with `t.mock.method`:**
```typescript
// Pattern from tests/generation-recovery-db.test.ts
const canceled: string[] = [];
t.mock.method(client.predictions, "cancel", async (id: string) => {
  canceled.push(id);
});
```

4. **Client `fetch` Stubbing + Environment Variable Scoped Helpers:**
```typescript
// Pattern from tests/openai-images.test.ts
function setKey(t: { after: (fn: () => void) => void }, value: string) {
  const original = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = value;
  t.after(() => {
    if (original === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = original;
  });
}
```

**What to Mock:**
- External paid APIs (OpenAI Images API, Replicate predictions, Stripe checkout/fetch endpoints).
- Object storage (R2 `readImage` / `saveImage` replaced with an in-memory `Map<string, Buffer>`).
- Browser `fetch` in client component tests.

**What NOT to Mock:**
- SQL query semantics and Drizzle ORM queries when testing DB-backed flows — use `PGlite` with real DDL/migrations from `db/migrations/`.
- Pure domain logic (prompt builders, vibe selection plans, checkout intent parsing, theme catalogs).
- Image manipulation when testing real buffers — generate tiny synthetic buffers with `sharp` (e.g., 2×2 PNG in `tests/openai-jobs.test.ts`).

## Fixtures and Factories

**Test Data:**
- Define inline fixture constants and local `seed(...)` factory helpers inside each test file. No shared `tests/fixtures/` directory exists.
- Use `randomUUID()` from `node:crypto` when seeding records against a shared Postgres database (`tests/generation-recovery-db.test.ts`).
- Use `sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).png().toBuffer()` to create valid minimal PNG buffers (`tests/openai-jobs.test.ts`).

```typescript
// Seed factory pattern from tests/openai-jobs.test.ts
async function seed(id: string, state: "queued" | "running" = "queued") {
  await db.insert(schema.generations).values({
    id,
    userId: "test-user",
    themeId: "test-theme",
    prompt: input.prompt,
    providerId: "openai",
    subjectSnapshot: "[]",
    model: "openai-flare-medium",
    aspectRatio: "1:1",
  });
  await db
    .insert(schema.creditUsages)
    .values({ id: `credit-${id}`, generationId: id, userId: "test-user", credits: 1 });
}
```

**Location:**
- Inline within each `tests/*.test.ts` file.

## Coverage

**Requirements:** None enforced (no coverage threshold or CI gate is configured in `package.json`).

**View Coverage:**
```bash
node --import tsx --test --experimental-test-coverage tests/*.test.ts
```

## Test Types

**Unit Tests:**
- Majority of the suite. Tests pure domain modules (`tests/prompts.test.ts`, `tests/vibe-plan.test.ts`, `tests/theme-catalog.test.ts`, `tests/studio-intent.test.ts`, `tests/signup-email-policy.test.ts`, `tests/homepage-theme-ranking.test.ts`, `tests/merch-store.test.ts`, `tests/merch-export.test.ts`, `tests/preview-watermark.test.ts`).

**Component / UI Tests:**
- Render React client components via `createElement(...)` (not JSX, since test files are `.test.ts`) inside `JSDOM` with `@testing-library/react` (`tests/checkout-flow.test.ts`, `tests/prompt-examples.test.ts`). Wrap Next.js router-dependent components with `AppRouterContext` from `next/dist/shared/lib/app-router-context.shared-runtime`.

**Integration Tests (In-Memory & Real Postgres):**
- PGlite-backed tests verify full Drizzle queries, SQL migrations, locking/claim semantics, OAuth flows, and MCP tools (`tests/openai-jobs.test.ts`, `tests/agent-api.test.ts`, `tests/remote-mcp.test.ts`).
- `tests/generation-recovery-db.test.ts` runs against a real local Postgres instance when `TEST_DATABASE_URL` is set (and asserts hostname is localhost and DB name matches `/recovery_test/`).

**CLI Subprocess Tests:**
- `tests/agent-cli.test.ts` executes `cli/familyshoot.mjs` using `execFileSync` / `spawnSync` against `process.execPath` to verify JSON output, exit codes, and filter validation without network calls.

**Static Content & Asset Parity Tests:**
- Verify translation key parity across `src/messages/*.json` (`tests/translation-messages.test.ts`), landing page links (`tests/holiday-landing-links.test.ts`), and public image assets on disk (`tests/christmas-card-presets.test.ts`, `tests/birthday-card-pages.test.ts`).

**E2E Tests:**
- Not used (no Playwright or Cypress configuration present).

## Common Patterns

**Async Testing:**
- Use `async () => { ... }` test callbacks directly with `await`; for React state transitions, use `waitFor` from `@testing-library/react`.

```typescript
// Pattern from tests/checkout-flow.test.ts
fireEvent.click(view.getByRole("button", { name: "Unlock to export" }));
await waitFor(() => {
  assert.equal(requests.length, 1);
});
```

**Error Testing:**
- Use `await assert.rejects(promise, regexOrPredicate)` for async errors and `assert.throws(() => fn())` for synchronous errors.

```typescript
// Pattern from tests/openai-images.test.ts
await assert.rejects(
  generateOpenAIImage(input, {
    readImage: async () => Buffer.from("ref"),
    fetch: async () =>
      new Response("Private provider details", {
        status: 429,
        headers: { "x-request-id": "limited" },
      }),
  }),
  (error: unknown) =>
    error instanceof OpenAIImageError &&
    error.status === 429 &&
    error.requestId === "limited" &&
    !error.message.includes("Private"),
);
```

---

*Testing analysis: 2026-12-10*
