---
last_mapped_commit: 2a9357d252550e3db642c78ebf62180f02d1066f
last_mapped_at: 2026-12-10
---
# Coding Conventions

**Analysis Date:** 2026-12-10

## Naming Patterns

**Files:**
- React components use `PascalCase.tsx` organized by feature domain under `src/components/<domain>/` (e.g., `src/components/billing/CheckoutButton.tsx`, `src/components/studio/ThemeBoard.tsx`, `src/components/ui/ConfirmDialog.tsx`).
- Library modules, data catalogs, and tests use `kebab-case.ts` (e.g., `src/lib/billing-queries.ts`, `src/lib/roster-validation.ts`, `src/data/occasion-pages.ts`, `tests/checkout-flow.test.ts`).
- Database query modules end with `-queries.ts` (`src/lib/billing-queries.ts`, `src/lib/roster-queries.ts`, `src/lib/generate-queries.ts`, `src/lib/album-queries.ts`, `src/lib/admin-queries.ts`, `src/lib/gift-queries.ts`, `src/lib/refine-queries.ts`, `src/lib/share-queries.ts`, `src/lib/upscale-queries.ts`, `src/lib/retention-queries.ts`).
- Next.js App Router conventions use lowercase reserved filenames (`page.tsx`, `layout.tsx`, `route.ts`) inside `src/app/`.
- Node operational scripts and CLI entrypoints use `.mjs` in `kebab-case` (`scripts/check-node-version.mjs`, `cli/familyshoot.mjs`).
- SQL migrations use zero-padded sequential prefixes in `db/migrations/` (`db/migrations/0000_init.sql` through `db/migrations/0020_remote_mcp.sql`).

**Functions:**
- Use `camelCase` for functions, helpers, and hooks (`startGeneration`, `getCreditBalance`, `listRoster`, `parseCheckoutIntent`).
- Use `PascalCase` for React component functions (`CheckoutButton`, `ConfirmDialog`, `AlbumGrid`).
- Use `UPPER_CASE` HTTP verb names (`GET`, `POST`, `PATCH`, `DELETE`) for Next.js App Router route handlers (`src/app/api/**/route.ts`).
- Prefix boolean predicates with `is`, `has`, `should`, or `valid` (`isAdmin`, `isRateLimited`, `hasReplicateToken`, `shouldUseMockProviderFallback`, `validRedirect`).
- Prefix data-access helpers with verb + domain noun (`getCurrentUser`, `listRoster`, `addPerson`, `removePhoto`, `refundGenerationCreditUse`).

**Variables:**
- Use `camelCase` for local variables, parameters, and object properties.
- Use `SCREAMING_SNAKE_CASE` for module-level constants and configuration thresholds (`GENERATIONS_PER_MINUTE`, `TEMP_ROSTER_PERSON_CAP`, `ROSTER_NAME_MAX_LENGTH`, `GENERATION_TEMPORARILY_UNAVAILABLE_MESSAGE`, `PRO_PLAN`).
- Prefix unused parameters with `_` (e.g., `_input`, `_t`).

**Types:**
- Use `PascalCase` for exported types and classes (`ConfirmDialogProps`, `CreditBalanceReader`, `CheckoutIntent`, `GenerationProviderError`, `AgentError`).
- Prefer `type` aliases over `interface` across `src/` (78 `export type` declarations vs. 1 `export interface`).
- Name React component prop types `<ComponentName>Props` when extracted (e.g., `ConfirmDialogProps` in `src/components/ui/ConfirmDialog.tsx`), or type props inline for smaller components (e.g., `src/components/billing/CheckoutButton.tsx`).
- Name Zod validation schemas `<domain><Action>BodySchema` in `camelCase` (`rosterCreateBodySchema`, `rosterPatchBodySchema` in `src/lib/roster-validation.ts`).
- Name custom error classes `<Domain><Reason>Error` (`GenerationProviderError`, `OpenAIImageError`, `PreviewUnlockExpiredError`, `MerchExportTooLargeError`, `ReferenceInputUnavailableError`, `AgentError`, `OAuthError`).

## Code Style

**Formatting:**
- Prettier 3 (`.prettierrc.json`) and `.editorconfig` enforce formatting across the repo:
  - Double quotes (`"singleQuote": false`)
  - Semicolons required (`"semi": true`)
  - Trailing commas everywhere (`"trailingComma": "all"`)
  - 100-character print width (`"printWidth": 100`)
  - 2-space indentation (`"tabWidth": 2`, `"useTabs": false`)
  - LF line endings (`"endOfLine": "lf"`)
  - Parentheses around all arrow function parameters (`"arrowParens": "always"`)
- Run `npm run format` to format and `npm run format:check` to verify.
- `.prettierignore` excludes `.next`, `public`, `db/auth-migrations`, `*.svg`, `*.min.*`, and `todo`.

**Linting:**
- ESLint 9 flat config in `eslint.config.mjs` extends `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`.
- Ignores `.next/**`, `node_modules/**`, and `storage/**`.
- Run `npm run lint` (`eslint .`) to verify lint compliance.

**TypeScript:**
- Strict mode enabled (`"strict": true`) in `tsconfig.json` targeting `ES2022` with `"moduleResolution": "bundler"` and `"jsx": "react-jsx"`.
- Use explicit `import type` (or inline `type` specifier) for type-only imports (e.g., `import type { NextRequest } from "next/server";`, `import { useEffect, type ReactNode } from "react";`).

## Import Organization

**Order:**
1. Node built-in modules using the `node:` protocol (`import { createHash, randomBytes } from "node:crypto";`, `import { readFileSync } from "node:fs";`).
2. Framework and third-party packages (`next/server`, `react`, `zod`, `drizzle-orm`, `framer-motion`).
3. Internal absolute imports via path aliases (`@/lib/...`, `@/components/...`, `@/data/...`, `@/db/...`).
4. Relative imports (`./mock`, `./types`, `../src/lib/...` in tests).

**Path Aliases:**
- `@/*` maps to `./src/*` (`tsconfig.json`).
- `@/db/*` maps to `./db/*` (`tsconfig.json`).
- Always use `@/` aliases inside `src/` rather than deep relative paths (`../../`).
- In `tests/*.test.ts`, use relative paths (`../src/...`, `../cli/...`) because tests run directly via `node --import tsx --test`.

## Error Handling

**Patterns:**
- **API Route Handlers (`src/app/api/**/route.ts`):**
  - Export `export const runtime = "nodejs";` (and `export const dynamic = "force-dynamic";` or `export const maxDuration = 300;` where appropriate).
  - Guard auth first (`getCurrentUser()` -> `401`), then rate limits (`isRateLimited(...)` -> `429`), then parse JSON safely (`await req.json().catch(() => null)` -> `400`).
  - Validate request payloads with Zod `.strict()` schemas using `.safeParse(json)` and return `error.issues[0]?.message` on `400`.
  - Wrap domain calls in `try/catch`, narrow `err instanceof Error` or domain error classes, and return structured `NextResponse.json({ error: ... }, { status })` without leaking internal provider details.

```typescript
// Pattern from src/app/api/generate/route.ts
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (await isRateLimited(`ai:generate:${user.id}`, GENERATIONS_PER_MINUTE)) {
    return NextResponse.json(
      { error: "Too many generation attempts. Try again in a minute." },
      { status: 429 },
    );
  }
  const json = await req.json().catch(() => null);
  if (!json) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  try {
    const result = await startGeneration(json, { userId: user.id });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed";
    const providerFailure = err instanceof GenerationProviderError;
    return NextResponse.json(
      { error: providerFailure ? toPublicGenerationFailure(err) : message },
      { status: providerFailure ? 503 : 500 },
    );
  }
}
```

- **Custom Error Classes:** Subclass `Error` for domain-specific failure modes that callers or route handlers branch on (`GenerationProviderError` in `src/lib/generation-errors.ts`, `AgentError` in `src/lib/agent-access.ts`, `OpenAIImageError` in `src/lib/openai/images.ts`, `OAuthError` in `src/lib/mcp-oauth.ts`, `PreviewUnlockExpiredError` in `src/lib/generate-queries.ts`, `MerchExportTooLargeError` in `src/lib/merch-export.ts`).
- **Agent / MCP APIs:** Use centralized failure helpers (`agentFailure` in `src/lib/agent-access.ts`) that map known `AgentError` codes/statuses and return generic `503` responses with `Cache-Control: no-store` for unexpected failures.
- **Client Components:** Catch errors in async handlers, normalize with `err instanceof Error ? err.message : "Fallback message"`, store in local state, and render with `role="alert"` or delegate via an `onError` callback (`src/components/billing/CheckoutButton.tsx`).

## Logging

**Framework:** Native `console` (`console.error`, `console.warn`, `console.info`). No external structured logging library is used.

**Patterns:**
- Use `console.error("<context> failed", err)` in API routes and server pages when unexpected errors occur (e.g., `src/app/api/roster/people/route.ts`, `src/app/page.tsx`).
- Use `console.warn(...)` for non-fatal degradation, fallback paths, or cleanup failures (e.g., Upstash Redis fallback in `src/lib/request-limits.ts`, missing R2 objects in `src/app/api/export/album/route.ts`, orphan Stripe customers in `src/app/api/stripe/checkout/route.ts`).
- Use `console.info(...)` for audit-worthy operational events (e.g., `src/app/api/agent/reports/[report]/route.ts`).
- Avoid logging raw secrets, tokens, or PII; in sensitive paths like `src/lib/agent-access.ts` and `src/lib/mcp-oauth.ts`, log only `error instanceof Error ? error.name : "unknown"`.

## Comments

**When to Comment:**
- Write concise comments explaining *why* a constraint, security invariant, or concurrency guard exists — not *what* the syntax does.
- Examples: lazy proxy rationale in `src/lib/db.ts`, per-tab checkout deduplication in `src/components/billing/CheckoutButton.tsx`, CSP `form-action` browser behavior in `src/lib/agent-access.ts`, Better Auth role format in `src/lib/auth-helpers.ts`.

**JSDoc/TSDoc:**
- Use single-line or short multi-line `/** ... */` JSDoc blocks on exported auth helpers (`src/lib/auth-helpers.ts`), provider facades (`src/lib/providers/index.ts`), and non-obvious type properties (`src/lib/providers/types.ts`, `src/components/ui/ConfirmDialog.tsx`).
- Omit `@param` / `@returns` tags when TypeScript signatures already express the contract.

## Function Design

**Size:**
- Keep pure domain utilities and validation helpers small and focused (`src/lib/roster-validation.ts`, `src/lib/vibe-selection-plan.ts`, `src/lib/checkout-intent.ts`).
- Extract reusable lookup tables and helper functions at module scope (e.g., `confirmClassByTone` in `src/components/ui/ConfirmDialog.tsx`, `tempRosterPersonCount` in `src/app/api/roster/people/route.ts`).

**Parameters:**
- Pass an options object when a function takes more than 2–3 arguments or optional dependencies (e.g., `generateOpenAIImage(input, dependencies)` in `src/lib/openai/images.ts`).
- Accept injectable dependencies (such as `fetch`, `readImage`, `saveImage`, or a Drizzle `reader: CreditBalanceReader`) to keep business logic testable without global monkey-patching (`src/lib/billing-queries.ts`, `src/lib/openai/images.ts`, `src/lib/openai/jobs.ts`).

**Return Values:**
- Return `null` (not `undefined`) for "not found" or invalid parse results (`getCurrentUser`, `getCurrentSubscription`, `parseCheckoutIntent`).
- Wrap per-request server reads with React `cache()` in `src/lib/*-queries.ts` and `src/lib/auth-helpers.ts` so layouts, pages, and nested Server Components deduplicate database and session lookups within a single render pass.

## Module Design

**Exports:**
- **React Components (`src/components/`):** Use `export default function ComponentName(...)` for primary component files (69 of 77 component exports). Use named exports for secondary prop types (`export type ConfirmDialogProps`) or multi-primitive helper modules (`src/components/admin/AnalyticsPrimitives.tsx`).
- **Client vs. Server Components:** Default to React Server Components; add `"use client";` as the first line only when hooks, browser APIs, event handlers, or Framer Motion are required. Do not use Next.js Server Actions (`"use server"` is not used anywhere in `src/`); perform all mutations through `src/app/api/**/route.ts`.
- **Library Modules (`src/lib/`, `src/data/`):** Use named exports exclusively (`export function`, `export const`, `export type`, `export class`).
- **Database Access (`src/lib/db.ts`):** Import `{ db, schema }` from `@/lib/db`. `db` is a lazy `Proxy` backed by `globalThis.__db`, preventing eager connections during Next.js builds and enabling in-memory PGlite injection in tests.

**Barrel Files:**
- Avoid barrel files (`index.ts`). The only barrel/facade in `src/` is `src/lib/providers/index.ts`, which intentionally routes `runRefine` and `runUpscale` between Replicate and `MockProvider`. Import directly from concrete module paths everywhere else.

---

*Convention analysis: 2026-12-10*
