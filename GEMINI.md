<!-- GSD:project-start source:PROJECT.md -->

## Project

**FamilyShoot — Identity & Likeness Quality Fix**

FamilyShoot is a Next.js AI family photoshoot and greeting card web application where users upload reference photos of family members, pick a theme/vibe, and generate sets of 4 studio-quality portraits using Replicate and OpenAI image models. Right now, ~60% of generated shoots receive a thumbs down because the generated people do not resemble the people in the input photos — especially in multi-person shoots (3+ people) where faces blend together or lose likeness, even though the settings and lighting look good. This project diagnoses the root causes in the reference-handling, cropping, and prompt-engineering pipeline and ships targeted fixes strictly within the existing configured models.

**Core Value:** Every family member in a generated photo — especially in 3+ person group shoots — must clearly resemble their uploaded input photos without blending faces together.

### Constraints

- **Models & Providers**: Stick strictly to current configured models (Replicate / OpenAI) — fix reference handling, cropping, and prompt engineering only
- **Dual-Path Parity**: Both Replicate (`src/lib/replicate/generate.ts`) and direct OpenAI (`src/lib/openai/*`) paths must stay consistent and unbroken
- **Validation Mode**: Code-only verification during implementation; manual staging/prod test shoots by the user for final visual likeness sign-off
- **Credit & UX Safety**: Preserve existing credit-ledger semantics, free-preview flow, and Studio UI contracts without breaking active users

<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->

## Technology Stack

## Languages

- TypeScript 5.9.3 - Application code, API routes, database schema, shared libraries, and tests (`src/`, `db/`, `tests/`)
- JavaScript (ESM `.mjs`) - Node runtime scripts, CLI utility, and build configs (`scripts/`, `cli/familyshoot.mjs`, `eslint.config.mjs`, `postcss.config.mjs`)
- SQL (PostgreSQL) - Hand-authored and Drizzle-managed schema migrations (`db/migrations/*.sql`)
- CSS - Tailwind CSS v4 styles and landing page styles (`src/app/globals.css`, `src/app/cards-landing/landing-cards.css`)

## Runtime

- Node.js `>=24.22.1 <25` (pinned to `24.22.1` in `.nvmrc` and enforced at `predev`, `prebuild`, and `prestart` via `scripts/check-node-version.mjs`)
- Next.js Node.js runtime (`export const runtime = "nodejs"`) for server routes that use `sharp`, Postgres, Stripe, R2, and MCP
- npm (engines enforced via `package.json`)
- Lockfile: `package-lock.json` present

## Frameworks

- Next.js `16.5.0` (App Router) - Full-stack web framework, SSR/RSC, Route Handlers, `next/font/google`, `next/script`, and `src/proxy.ts` request proxy
- React `19.3.1` & React DOM `19.3.1` - UI rendering
- Tailwind CSS `^4.3.5` with `@tailwindcss/postcss` `^4.3.5` - Utility-first styling (`postcss.config.mjs`)
- `next-intl` `^4.16.3` - Internationalization across 5 locales (`en`, `de`, `uk`, `ru`, `es`) configured via `next.config.ts`, `src/i18n/request.ts`, `src/lib/i18n/locales.ts`, and `src/messages/*.json`
- Node.js built-in test runner (`node --import tsx --test tests/*.test.ts`)
- `@testing-library/react` `^16.3.3` + `jsdom` `^30.1.3` - Component and DOM testing
- `@electric-sql/pglite` `^0.5.17` - Embedded PostgreSQL for database integration tests without an external Postgres instance
- `tsx` `^4.23.15` - TypeScript execution for tests and scripts
- ESLint `^9.39.5` with `eslint-config-next` `16.5.0` (`core-web-vitals` + `typescript` presets in `eslint.config.mjs`)
- Prettier `^3.10.2` (`.prettierrc.json`, `.prettierignore`)
- `drizzle-kit` `^0.31.11` - Schema push, migration generation, and Drizzle Studio (`drizzle.config.ts`, `drizzle.auth.config.ts`)

## Key Dependencies

- `drizzle-orm` `^0.45.4` + `postgres` `^3.4.10` (`postgres.js`) - PostgreSQL ORM and connection pooling (`src/lib/db.ts`, `db/schema.ts`, `db/auth-schema.ts`)
- `better-auth` `^1.7.29` - Authentication framework with Drizzle PG adapter, `emailOTP`, `admin`, and Google OAuth (`src/lib/auth.ts`)
- `stripe` `22.4.0` - Checkout sessions, subscriptions, billing portal, and webhook verification (`src/lib/stripe.ts`, `src/app/api/stripe/*`)
- `replicate` `^1.4.0` - AI image generation, refinement, and upscaling client (`src/lib/replicate/client.ts`)
- `@aws-sdk/client-s3` `^3.1185.0` & `@aws-sdk/s3-request-presigner` `^3.1185.0` - S3-compatible object storage and presigned PUT uploads for Cloudflare R2 (`src/lib/storage.ts`)
- `sharp` `0.35.6` - Server-side image validation, EXIF stripping, resizing, watermarking, and format conversion (`serverExternalPackages: ["sharp"]` in `next.config.ts`)
- `@modelcontextprotocol/sdk` `^1.32.2` - Remote MCP server over Streamable HTTP (`src/lib/mcp-server.ts`, `src/app/api/mcp/route.ts`)
- `zod` `^4.6.7` - Runtime schema validation for API inputs, OpenAI image job payloads, and MCP tool schemas
- `@rolino/nextjs-blog` `0.5.0-beta.0` - Headless blog delivery and cache-tag revalidation (`src/lib/rolino-blog.ts`, `src/app/api/rolino/revalidate/route.ts`)
- `archiver` `^8.0.0` - ZIP archive streaming for album exports (`src/app/api/export/album/route.ts`)
- `disposable-email-domains` `^1.0.62` - Local blocklist preventing temporary emails at signup (`src/lib/signup-email-policy.ts`)
- `framer-motion` `^12.43.0` - UI animations (`src/components/motion/*`)
- `recharts` `^3.11.3` - Admin analytics charts (`src/app/admin/TrendChart.tsx`)
- `nanoid` `5.1.16` - Compact unique IDs for DB records and object keys
- `clsx` `^2.1.1` - Conditional CSS class composition

## Configuration

- Local environment files present: `.env.example` and `.env.local` (contents not inspected)
- Loaded automatically by Next.js and explicitly via `@next/env` (`loadEnvConfig`) in `drizzle.config.ts` and `drizzle.auth.config.ts`
- Dev mock mode supported via `MOCK_MODE` / `NEXT_PUBLIC_MOCK_MODE` (`src/lib/runtime-flags.ts`, `src/lib/providers/mock.ts`)
- Feature flags and origins: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_OG_IMAGE_URL`, `NEXT_PUBLIC_MERCH_STORE_ENABLED`, `NEXT_PUBLIC_MERCH_STORE_ORIGIN`, `FAMILYSHOOT_MCP_ORIGIN`, `FAMILYSHOOT_MCP_ALLOWED_ORIGINS`
- `next.config.ts` - `next-intl` plugin, `sharp` externalization, `media.getrolino.com` remote image pattern, `/cards-landing` redirect, security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, `X-Robots-Tag` on `/share/*`)
- `tsconfig.json` - Strict TypeScript (`target: ES2022`, `moduleResolution: bundler`, path aliases `@/*` → `./src/*` and `@/db/*` → `./db/*`)
- `drizzle.config.ts` & `drizzle.auth.config.ts` - PostgreSQL dialect scoped to the `familyphotoai` schema; prefers `DIRECT_URL` over `DATABASE_URL`
- `vercel.json` - Vercel Cron schedules (`/api/admin/openai-jobs` every 5 minutes, `/api/admin/cleanup-expired` daily at 07:00 UTC)
- `src/proxy.ts` - Host-based routing (`familyshoot.ai` → `/cards` rewrite / `familyshoot.com` 301 redirect) and locale prefix rewriting
- `cli/package.json` - Separate private ESM package (`familyshoot-cli`, Node `>=24`) exposing `cli/familyshoot.mjs`

## Platform Requirements

- Node.js `24.22.1` (24.x `<25`) enforced by `scripts/check-node-version.mjs`
- Dev server runs on port `3010` (`npm run dev` → `next dev -p 3010`)
- PostgreSQL database (or PGlite for unit/integration tests) and optional mock mode (`NEXT_PUBLIC_MOCK_MODE=1`) for zero-cost local development
- Vercel (Node.js 24.x runtime, serverless functions with `maxDuration` up to `300`s on background/cron routes, `.vercelignore`, `vercel.json` crons)
- Direct browser-to-R2 presigned PUT uploads to stay under Vercel's 4.5 MB serverless request body limit (`src/lib/storage.ts`)
- PostgreSQL with connection pooling (`prepare: false` for PgBouncer/transaction pooler compatibility in `src/lib/db.ts`)

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

## Naming Patterns

- React components use `PascalCase.tsx` organized by feature domain under `src/components/<domain>/` (e.g., `src/components/billing/CheckoutButton.tsx`, `src/components/studio/ThemeBoard.tsx`, `src/components/ui/ConfirmDialog.tsx`).
- Library modules, data catalogs, and tests use `kebab-case.ts` (e.g., `src/lib/billing-queries.ts`, `src/lib/roster-validation.ts`, `src/data/occasion-pages.ts`, `tests/checkout-flow.test.ts`).
- Database query modules end with `-queries.ts` (`src/lib/billing-queries.ts`, `src/lib/roster-queries.ts`, `src/lib/generate-queries.ts`, `src/lib/album-queries.ts`, `src/lib/admin-queries.ts`, `src/lib/gift-queries.ts`, `src/lib/refine-queries.ts`, `src/lib/share-queries.ts`, `src/lib/upscale-queries.ts`, `src/lib/retention-queries.ts`).
- Next.js App Router conventions use lowercase reserved filenames (`page.tsx`, `layout.tsx`, `route.ts`) inside `src/app/`.
- Node operational scripts and CLI entrypoints use `.mjs` in `kebab-case` (`scripts/check-node-version.mjs`, `cli/familyshoot.mjs`).
- SQL migrations use zero-padded sequential prefixes in `db/migrations/` (`db/migrations/0000_init.sql` through `db/migrations/0020_remote_mcp.sql`).
- Use `camelCase` for functions, helpers, and hooks (`startGeneration`, `getCreditBalance`, `listRoster`, `parseCheckoutIntent`).
- Use `PascalCase` for React component functions (`CheckoutButton`, `ConfirmDialog`, `AlbumGrid`).
- Use `UPPER_CASE` HTTP verb names (`GET`, `POST`, `PATCH`, `DELETE`) for Next.js App Router route handlers (`src/app/api/**/route.ts`).
- Prefix boolean predicates with `is`, `has`, `should`, or `valid` (`isAdmin`, `isRateLimited`, `hasReplicateToken`, `shouldUseMockProviderFallback`, `validRedirect`).
- Prefix data-access helpers with verb + domain noun (`getCurrentUser`, `listRoster`, `addPerson`, `removePhoto`, `refundGenerationCreditUse`).
- Use `camelCase` for local variables, parameters, and object properties.
- Use `SCREAMING_SNAKE_CASE` for module-level constants and configuration thresholds (`GENERATIONS_PER_MINUTE`, `TEMP_ROSTER_PERSON_CAP`, `ROSTER_NAME_MAX_LENGTH`, `GENERATION_TEMPORARILY_UNAVAILABLE_MESSAGE`, `PRO_PLAN`).
- Prefix unused parameters with `_` (e.g., `_input`, `_t`).
- Use `PascalCase` for exported types and classes (`ConfirmDialogProps`, `CreditBalanceReader`, `CheckoutIntent`, `GenerationProviderError`, `AgentError`).
- Prefer `type` aliases over `interface` across `src/` (78 `export type` declarations vs. 1 `export interface`).
- Name React component prop types `<ComponentName>Props` when extracted (e.g., `ConfirmDialogProps` in `src/components/ui/ConfirmDialog.tsx`), or type props inline for smaller components (e.g., `src/components/billing/CheckoutButton.tsx`).
- Name Zod validation schemas `<domain><Action>BodySchema` in `camelCase` (`rosterCreateBodySchema`, `rosterPatchBodySchema` in `src/lib/roster-validation.ts`).
- Name custom error classes `<Domain><Reason>Error` (`GenerationProviderError`, `OpenAIImageError`, `PreviewUnlockExpiredError`, `MerchExportTooLargeError`, `ReferenceInputUnavailableError`, `AgentError`, `OAuthError`).

## Code Style

- Prettier 3 (`.prettierrc.json`) and `.editorconfig` enforce formatting across the repo:
- Run `npm run format` to format and `npm run format:check` to verify.
- `.prettierignore` excludes `.next`, `public`, `db/auth-migrations`, `*.svg`, `*.min.*`, and `todo`.
- ESLint 9 flat config in `eslint.config.mjs` extends `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`.
- Ignores `.next/**`, `node_modules/**`, and `storage/**`.
- Run `npm run lint` (`eslint .`) to verify lint compliance.
- Strict mode enabled (`"strict": true`) in `tsconfig.json` targeting `ES2022` with `"moduleResolution": "bundler"` and `"jsx": "react-jsx"`.
- Use explicit `import type` (or inline `type` specifier) for type-only imports (e.g., `import type { NextRequest } from "next/server";`, `import { useEffect, type ReactNode } from "react";`).

## Import Organization

- `@/*` maps to `./src/*` (`tsconfig.json`).
- `@/db/*` maps to `./db/*` (`tsconfig.json`).
- Always use `@/` aliases inside `src/` rather than deep relative paths (`../../`).
- In `tests/*.test.ts`, use relative paths (`../src/...`, `../cli/...`) because tests run directly via `node --import tsx --test`.

## Error Handling

- **API Route Handlers (`src/app/api/**/route.ts`):**
- **Custom Error Classes:** Subclass `Error` for domain-specific failure modes that callers or route handlers branch on (`GenerationProviderError` in `src/lib/generation-errors.ts`, `AgentError` in `src/lib/agent-access.ts`, `OpenAIImageError` in `src/lib/openai/images.ts`, `OAuthError` in `src/lib/mcp-oauth.ts`, `PreviewUnlockExpiredError` in `src/lib/generate-queries.ts`, `MerchExportTooLargeError` in `src/lib/merch-export.ts`).
- **Agent / MCP APIs:** Use centralized failure helpers (`agentFailure` in `src/lib/agent-access.ts`) that map known `AgentError` codes/statuses and return generic `503` responses with `Cache-Control: no-store` for unexpected failures.
- **Client Components:** Catch errors in async handlers, normalize with `err instanceof Error ? err.message : "Fallback message"`, store in local state, and render with `role="alert"` or delegate via an `onError` callback (`src/components/billing/CheckoutButton.tsx`).

## Logging

- Use `console.error("<context> failed", err)` in API routes and server pages when unexpected errors occur (e.g., `src/app/api/roster/people/route.ts`, `src/app/page.tsx`).
- Use `console.warn(...)` for non-fatal degradation, fallback paths, or cleanup failures (e.g., Upstash Redis fallback in `src/lib/request-limits.ts`, missing R2 objects in `src/app/api/export/album/route.ts`, orphan Stripe customers in `src/app/api/stripe/checkout/route.ts`).
- Use `console.info(...)` for audit-worthy operational events (e.g., `src/app/api/agent/reports/[report]/route.ts`).
- Avoid logging raw secrets, tokens, or PII; in sensitive paths like `src/lib/agent-access.ts` and `src/lib/mcp-oauth.ts`, log only `error instanceof Error ? error.name : "unknown"`.

## Comments

- Write concise comments explaining *why* a constraint, security invariant, or concurrency guard exists — not *what* the syntax does.
- Examples: lazy proxy rationale in `src/lib/db.ts`, per-tab checkout deduplication in `src/components/billing/CheckoutButton.tsx`, CSP `form-action` browser behavior in `src/lib/agent-access.ts`, Better Auth role format in `src/lib/auth-helpers.ts`.
- Use single-line or short multi-line `/** ... */` JSDoc blocks on exported auth helpers (`src/lib/auth-helpers.ts`), provider facades (`src/lib/providers/index.ts`), and non-obvious type properties (`src/lib/providers/types.ts`, `src/components/ui/ConfirmDialog.tsx`).
- Omit `@param` / `@returns` tags when TypeScript signatures already express the contract.

## Function Design

- Keep pure domain utilities and validation helpers small and focused (`src/lib/roster-validation.ts`, `src/lib/vibe-selection-plan.ts`, `src/lib/checkout-intent.ts`).
- Extract reusable lookup tables and helper functions at module scope (e.g., `confirmClassByTone` in `src/components/ui/ConfirmDialog.tsx`, `tempRosterPersonCount` in `src/app/api/roster/people/route.ts`).
- Pass an options object when a function takes more than 2–3 arguments or optional dependencies (e.g., `generateOpenAIImage(input, dependencies)` in `src/lib/openai/images.ts`).
- Accept injectable dependencies (such as `fetch`, `readImage`, `saveImage`, or a Drizzle `reader: CreditBalanceReader`) to keep business logic testable without global monkey-patching (`src/lib/billing-queries.ts`, `src/lib/openai/images.ts`, `src/lib/openai/jobs.ts`).
- Return `null` (not `undefined`) for "not found" or invalid parse results (`getCurrentUser`, `getCurrentSubscription`, `parseCheckoutIntent`).
- Wrap per-request server reads with React `cache()` in `src/lib/*-queries.ts` and `src/lib/auth-helpers.ts` so layouts, pages, and nested Server Components deduplicate database and session lookups within a single render pass.

## Module Design

- **React Components (`src/components/`):** Use `export default function ComponentName(...)` for primary component files (69 of 77 component exports). Use named exports for secondary prop types (`export type ConfirmDialogProps`) or multi-primitive helper modules (`src/components/admin/AnalyticsPrimitives.tsx`).
- **Client vs. Server Components:** Default to React Server Components; add `"use client";` as the first line only when hooks, browser APIs, event handlers, or Framer Motion are required. Do not use Next.js Server Actions (`"use server"` is not used anywhere in `src/`); perform all mutations through `src/app/api/**/route.ts`.
- **Library Modules (`src/lib/`, `src/data/`):** Use named exports exclusively (`export function`, `export const`, `export type`, `export class`).
- **Database Access (`src/lib/db.ts`):** Import `{ db, schema }` from `@/lib/db`. `db` is a lazy `Proxy` backed by `globalThis.__db`, preventing eager connections during Next.js builds and enabling in-memory PGlite injection in tests.
- Avoid barrel files (`index.ts`). The only barrel/facade in `src/` is `src/lib/providers/index.ts`, which intentionally routes `runRefine` and `runUpscale` between Replicate and `MockProvider`. Import directly from concrete module paths everywhere else.

<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

## System Overview

```text

```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Request Proxy | Host-based routing (`familyshoot.ai` -> `/cards` or 301 to `familyshoot.com`) and locale prefix rewriting (`en`, `de`, `uk`, `ru`, `es`) via `x-familyshoot-locale` header | `src/proxy.ts` |
| Root Layout & i18n | Loads request locale, mounts `NextIntlClientProvider`, JSON-LD schemas, analytics, and global chrome | `src/app/layout.tsx`, `src/i18n/request.ts` |
| Auth & Session | Better Auth with Google OAuth, 6-digit Email OTP, disposable-email blocking, and `admin` role plugin | `src/lib/auth.ts`, `src/lib/auth-helpers.ts`, `db/auth-schema.ts` |
| Guest Roster Bridge | Signed `fs_temp_roster` HttpOnly cookie enabling anonymous roster creation and photo uploads before sign-in | `src/lib/temp-roster.ts` |
| Studio Workflow | Multi-step React UI: Roster -> Output/Theme -> Generation Board -> Refine -> Album/Export/Print | `src/app/studio/*`, `src/components/studio/*` |
| Generation Orchestrator | Validates shoot input, deducts credits or enforces one-time free preview, builds prompts, dispatches to Replicate or OpenAI, reconciles 4 output slots, and refunds on failure | `src/lib/generate-queries.ts` |
| Image Providers | Replicate SDK client (Flux, Nano Banana 2/3/Pro, GPT Image, Clarity/Real-ESRGAN upscalers), direct OpenAI Image job runner, and local Mock provider | `src/lib/replicate/*`, `src/lib/openai/*`, `src/lib/providers/*` |
| Object Storage | S3-compatible Cloudflare R2 client for presigned uploads, `sharp` normalization/EXIF stripping, image streaming, and retention cleanup | `src/lib/storage.ts`, `src/lib/cleanup-expired.ts` |
| Billing & Credits | Credit ledger (`credit_transactions` + `credit_grants` - `credit_usages`), Pro subscriptions, gift codes, and Stripe Checkout/Webhook fulfillment | `src/lib/billing-queries.ts`, `src/lib/gift-queries.ts`, `src/app/api/stripe/*` |
| Private Image Proxy | Authenticated image delivery with dynamic `sharp` watermarking for un-unlocked free previews and retention-cutoff enforcement | `src/app/api/images/[id]/route.ts`, `src/lib/watermark.ts` |
| Admin & Cron Workers | Admin dashboard, runtime model/method settings (`app_settings`), impersonation, and Vercel Cron endpoints for OpenAI job recovery and expired asset cleanup | `src/app/admin/*`, `src/app/api/admin/*`, `vercel.json` |
| Agent CLI & Remote MCP | Read-only aggregate analytics exposed over Streamable HTTP MCP with OAuth 2.1 PKCE and a standalone Node CLI | `src/lib/mcp-server.ts`, `src/lib/mcp-oauth.ts`, `src/lib/agent-reports.ts`, `cli/familyshoot.mjs` |
| SEO & Blog Engine | Static catalog landing pages (`/[slug]`, `/birthday-cards/*`, `/vibes`, `/cards`, `/styles`) plus Markdown & Rolino headless blog | `src/data/*`, `src/app/[slug]/page.tsx`, `src/lib/blog.ts`, `src/lib/rolino-blog.ts` |

## Pattern Overview

- **Zero Server Actions:** All client-to-server mutations use explicit REST Route Handlers under `src/app/api/**` (no `"use server"` modules). Server Components read directly from `src/lib/*-queries.ts`.
- **Single-Schema Multi-Domain Postgres:** All application and auth tables reside in the `familyphotoai` PostgreSQL schema (`db/schema.ts`, `db/auth-schema.ts`), accessed through a lazy Drizzle ORM proxy (`src/lib/db.ts`).
- **Dual Async Generation Pipeline:** Replicate shoots fan out 4 predictions and reconcile on client poll (`GET /api/generate/[id]`), while direct OpenAI shoots enqueue 4 rows in `image_jobs`, execute in Next.js `after()` background callbacks, and recover via a 5-minute Vercel Cron (`/api/admin/openai-jobs`).
- **Ledger-Based Credit Accounting:** Credits are never stored as a mutable balance column; balance is computed transactionally as `SUM(completed credit_transactions) + SUM(credit_grants) - SUM(credit_usages)` (`src/lib/billing-queries.ts`).
- **Presigned Direct-to-R2 Uploads:** Reference photos bypass serverless payload limits by signing a short-lived R2 `PUT` URL, uploading directly from the browser, then finalizing and normalizing via `sharp` on the server.

## Layers

- Purpose: Normalize hostnames (`familyshoot.ai` vs `familyshoot.com`) and resolve URL locale prefixes into an internal request header without duplicating App Router route trees.
- Location: `src/proxy.ts`, `next.config.ts`
- Contains: Host redirects/rewrites, locale prefix stripping, security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Permissions-Policy`, `X-Robots-Tag` on `/share/*`).
- Depends on: `src/lib/i18n/locales.ts`
- Used by: Every incoming HTTP request matching `config.matcher`.
- Purpose: Render marketing/SEO pages, authenticated Studio pages, public share pages, and Admin views.
- Location: `src/app/**` (pages/layouts) and `src/components/**` (UI modules grouped by domain: `studio`, `landing`, `billing`, `auth`, `admin`, `blog`, `i18n`, `motion`, `share`, `ui`).
- Contains: React Server Components for initial data loading and `"use client"` interactive boards/dialogs.
- Depends on: `src/lib/*-queries.ts`, `src/data/*`, `src/lib/auth-client.ts`, `next-intl`.
- Used by: End users via browser.
- Purpose: Expose JSON REST endpoints, binary image/ZIP streams, Stripe webhooks, OAuth 2.1 endpoints, and Streamable HTTP MCP transport.
- Location: `src/app/api/**`, `src/app/oauth/**`, `src/app/.well-known/**`, `src/app/cli/authorize/route.ts`
- Contains: Request authentication, rate limiting (`src/lib/request-limits.ts`), Zod payload validation, and HTTP status mapping.
- Depends on: Domain & Query Services Layer, `src/lib/auth-helpers.ts`, `src/lib/temp-roster.ts`.
- Used by: Client components, Stripe webhooks, Vercel Crons, MCP clients, and `cli/familyshoot.mjs`.
- Purpose: Encapsulate business rules, transactional DB writes, prompt engineering, theme catalogs, credit accounting, and provider orchestration.
- Location: `src/lib/*-queries.ts`, `src/lib/prompts.ts`, `src/lib/themes.ts`, `src/lib/theme-catalog.ts`, `src/lib/vibe-*.ts`, `src/lib/pricing-packs.ts`, `src/lib/agent-reports.ts`, `src/lib/mcp-server.ts`, `src/lib/mcp-oauth.ts`
- Contains: Pure domain functions and Drizzle database transactions.
- Depends on: Data & Infrastructure Layer (`src/lib/db.ts`, `src/lib/storage.ts`, `src/lib/replicate/*`, `src/lib/openai/*`, `src/lib/stripe.ts`).
- Used by: Route Handlers, Server Components, and operational scripts in `scripts/`.
- Purpose: Manage database schema/connections, object storage, external AI SDKs, payment SDK, rate limiting, and email delivery.
- Location: `db/schema.ts`, `db/auth-schema.ts`, `src/lib/db.ts`, `src/lib/storage.ts`, `src/lib/stripe.ts`, `src/lib/replicate/*`, `src/lib/openai/*`, `src/lib/providers/*`, `src/lib/auth-email.ts`
- Contains: Drizzle table definitions, S3/R2 client, Replicate/OpenAI/Stripe clients, Upstash Redis REST rate limiter with in-memory fallback.
- Depends on: Environment variables and external services.
- Used by: Domain & Query Services Layer.

## Data Flow

### Primary Request Path: Family Photoshoot Generation

### Secondary Flow: Stripe Checkout, Webhook Fulfillment & Preview Unlock

### Secondary Flow: Remote MCP & CLI Read-Only Analytics

- **Server State:** Postgres via Drizzle ORM; per-request deduplication via React `cache()` in `src/lib/auth-helpers.ts` (`getCurrentSession`) and `src/lib/billing-queries.ts` (`getCreditBalance`, `getCurrentSubscription`).
- **Client State:** Local React component state (`useState`/`useEffect`) with polling for active generations/refinements; pre-signin studio intent persisted in `sessionStorage`/`localStorage` via `src/lib/studio-intent.ts` and `src/lib/checkout-intent.ts`. No Redux/Zustand store.

## Key Abstractions

- Purpose: Defers PostgreSQL connection pool initialization until the first query executes, preventing connection exhaustion during Next.js build-time static analysis.
- Examples: `src/lib/db.ts`
- Pattern: ES `Proxy` wrapping a `globalThis.__db` singleton with `postgres(url, { prepare: false })`.
- Purpose: Central registry mapping internal model IDs (e.g., `gpt-image-2`, `nano-banana-3`, `openai-sunburst-medium`) to Replicate slugs or direct OpenAI models, quality tiers, aspect ratio support, and cost labels.
- Examples: `src/lib/replicate/models.ts`
- Pattern: Typed lookup table driving both runtime dispatch and admin UI pickers.
- Purpose: Separates prompt-engineering definitions (`src/lib/themes.ts`, `src/lib/theme-variations.ts`, `src/lib/card-art-styles.ts`) from SEO/marketing metadata (`src/data/vibes.ts`, `src/data/cards.ts`, `src/data/styles.ts`, `src/data/occasion-pages.ts`).
- Examples: `src/lib/themes.ts`, `src/lib/theme-catalog.ts`, `src/data/vibes.ts`
- Pattern: Static TypeScript registries indexed by slug/id, combined with runtime popularity ranking (`src/lib/homepage-theme-ranking.ts`).
- Purpose: Routes refinement and upscaling to Replicate in production or `MockProvider` in local development when `MOCK_MODE=1` or `REPLICATE_API_TOKEN` is unset.
- Examples: `src/lib/providers/index.ts`, `src/lib/providers/mock.ts`, `src/lib/providers/types.ts`, `src/lib/runtime-flags.ts`
- Pattern: Strategy / Adapter pattern.
- Purpose: Allows `src/lib/*-queries.ts` functions to be called from both Next.js request handlers and standalone Node CLI/maintenance scripts (`scripts/*.mjs`) without throwing missing static-generation-store errors.
- Examples: `src/lib/revalidate.ts`
- Pattern: Wrapper around `next/cache`'s `revalidatePath`.

## Entry Points

- Location: `src/proxy.ts`
- Triggers: Every non-static HTTP request.
- Responsibilities: Host routing (`familyshoot.ai` -> `/cards`), locale prefix stripping, `x-familyshoot-locale` header injection.
- Location: `src/app/page.tsx`, `src/app/studio/page.tsx` (redirects to `/studio/roster`), `src/app/studio/layout.tsx`
- Triggers: Browser navigation.
- Responsibilities: Render localized landing experience or authenticated Studio shell with credit badge and stepper.
- Location: `src/app/api/auth/[...all]/route.ts`
- Triggers: Sign-in, OTP verification, Google OAuth callbacks, session checks, admin impersonation.
- Responsibilities: Delegates to Better Auth (`toNextJsHandler(auth)`).
- Location: `src/app/api/admin/openai-jobs/route.ts` (`*/5 * * * *`), `src/app/api/admin/cleanup-expired/route.ts` (`0 7 * * *`) configured in `vercel.json`
- Triggers: Scheduled Vercel Cron requests authenticated with `Bearer ${CRON_SECRET}` (or admin session).
- Responsibilities: Recover stalled OpenAI image jobs and purge expired R2/DB studio assets in `after()`.
- Location: `src/app/api/mcp/route.ts`
- Triggers: External AI agents (Claude, ChatGPT, etc.) using Streamable HTTP MCP transport.
- Responsibilities: OAuth 2.1 Bearer verification, CORS/origin checks, Postgres-backed rate limiting, and dispatching 9 read-only analytics tools.
- Location: `cli/familyshoot.mjs`
- Triggers: `familyshoot <command>` invoked by an operator or local agent.
- Responsibilities: Browser PKCE login, local credential storage, and formatted/JSON output for aggregate reports.

## Architectural Constraints

- **Node.js Runtime for Media & AI:** All image upload, generation, refinement, upscale, export, webhook, and MCP routes explicitly declare `export const runtime = "nodejs"` (and `maxDuration = 300` for AI/cron routes) because `sharp`, `archiver`, `postgres`, and `@aws-sdk/client-s3` require Node APIs. `next.config.ts` marks `sharp` in `serverExternalPackages`.
- **Serverless Connection Pooling:** `src/lib/db.ts` configures `postgres` with `prepare: false` (required for PgBouncer/transaction poolers) and lazy connection creation via `Proxy`.
- **Module-Level Singletons & Global State:**
- **Eager Env Validation on Specific Modules:** `src/lib/auth.ts` and `src/lib/stripe.ts` throw at import time if `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, or `STRIPE_SECRET_KEY` are missing, unlike `src/lib/db.ts` and `src/lib/storage.ts` which validate lazily on first use.
- **No Circular Dependencies Observed:** Dependencies flow strictly downward: `src/app/**` -> `src/components/**` & `src/lib/*-queries.ts` -> `src/lib/{db,storage,replicate,openai,stripe}` -> `db/schema.ts`.
- **Strict Node Version Gate:** `package.json` enforces `node >=24.22.1 <25` via `scripts/check-node-version.mjs` in `predev`, `prebuild`, and `prestart`.

## Anti-Patterns

### Bypassing Presigned Uploads for Large Images

### Mutating Credits Outside the Ledger Tables

### Calling `next/cache`'s `revalidatePath` Directly in `src/lib/*-queries.ts`

### Eagerly Instantiating SDK Clients at Module Top Level

## Error Handling

- **Public-Safe AI Errors:** `GenerationProviderError` and `toPublicGenerationFailure()` in `src/lib/generation-errors.ts` sanitize upstream Replicate/OpenAI errors before persisting `generations.errorMessage` or returning `503` to clients.
- **Transactional Rollback & Credit Refund:** `markGenerationErrorAndRefundCredit()` (`src/lib/generate-queries.ts`) and `settleOpenAIGeneration()` (`src/lib/openai/jobs.ts`) delete the `credit_usages` row inside a `FOR UPDATE` transaction if a shoot fails or produces fewer than 4 OpenAI outputs.
- **Admin Route Obscurity:** `src/app/admin/layout.tsx` calls `notFound()` (404) instead of redirecting unauthenticated/non-admin users so the admin panel path is not leaked.
- **Non-Blocking Background Cleanup:** `after()` from `next/server` wraps non-critical side effects (welcome emails in `src/lib/auth.ts`, deleting `tmp/` R2 objects in `src/app/api/upload/finalize/route.ts`, cron job execution) with `.catch()` logging.

## Cross-Cutting Concerns

- Web/Studio routes use Better Auth session cookies via memoized `getCurrentSession()` / `getCurrentUser()` (`src/lib/auth-helpers.ts`).
- Guest roster endpoints fall back to HMAC-signed `fs_temp_roster` cookies (`src/lib/temp-roster.ts`).
- Admin UI/API checks `isAdmin()` / `requireAdmin()` against Better Auth's comma-separated `user.role` field.
- Cron endpoints accept `Authorization: Bearer ${CRON_SECRET}` or an admin session.
- Agent/CLI and MCP endpoints use hashed Bearer tokens (`agent_tokens`, `mcp_tokens`) validated via `src/lib/agent-access.ts` and `src/lib/mcp-oauth.ts`.

<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.agents/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
