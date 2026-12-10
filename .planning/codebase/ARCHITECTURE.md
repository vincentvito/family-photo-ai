---
last_mapped_commit: 2a9357d252550e3db642c78ebf62180f02d1066f
last_mapped_at: 2026-12-10
---
<!-- refreshed: 2026-12-10 -->
# Architecture

**Analysis Date:** 2026-12-10

## System Overview

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                        Edge / Request Proxy                             │
│  `src/proxy.ts` (host routing: familyshoot.ai -> /cards, locale header) │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
         ┌──────────────────────────┼──────────────────────────┐
         ▼                          ▼                          ▼
┌─────────────────────┐  ┌─────────────────────┐  ┌────────────────────────┐
│   Marketing & SEO   │  │   Studio & Admin    │  │   API / OAuth / MCP    │
│ `src/app/page.tsx`  │  │ `src/app/studio/*`  │  │  `src/app/api/**`      │
│ `src/app/[slug]/*`  │  │ `src/app/admin/*`   │  │  `src/app/oauth/*`     │
│ `src/app/blog/*`    │  │ `src/app/share/*`   │  │  `src/app/.well-known` │
└──────────┬──────────┘  └──────────┬──────────┘  └───────────┬────────────┘
           │                        │                         │
           └────────────────────────┴─────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     Domain & Query Services Layer                       │
│  `src/lib/*-queries.ts`, `src/lib/prompts.ts`, `src/lib/themes.ts`,     │
│  `src/lib/auth.ts`, `src/lib/mcp-server.ts`, `src/lib/agent-reports.ts` │
└──────────┬────────────────────────┬─────────────────────────┬───────────┘
           │                        │                         │
           ▼                        ▼                         ▼
┌─────────────────────┐  ┌─────────────────────┐  ┌────────────────────────┐
│  PostgreSQL (RDS/   │  │   Cloudflare R2     │  │   External AI / SaaS   │
│  Postgres via       │  │   Object Storage    │  │  Replicate, OpenAI,    │
│  Drizzle ORM)       │  │  `src/lib/storage`  │  │  Stripe, Upstash,      │
│ `src/lib/db.ts`     │  │  (S3-compatible)    │  │  Rolino Blog, Email    │
│ `db/schema.ts`      │  │                     │  │                        │
└─────────────────────┘  └─────────────────────┘  └────────────────────────┘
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

**Overall:** Modular Next.js App Router Monolith with REST Route Handlers, Lazy Database/SDK Singletons, and Async Polling/Queue Workers.

**Key Characteristics:**
- **Zero Server Actions:** All client-to-server mutations use explicit REST Route Handlers under `src/app/api/**` (no `"use server"` modules). Server Components read directly from `src/lib/*-queries.ts`.
- **Single-Schema Multi-Domain Postgres:** All application and auth tables reside in the `familyphotoai` PostgreSQL schema (`db/schema.ts`, `db/auth-schema.ts`), accessed through a lazy Drizzle ORM proxy (`src/lib/db.ts`).
- **Dual Async Generation Pipeline:** Replicate shoots fan out 4 predictions and reconcile on client poll (`GET /api/generate/[id]`), while direct OpenAI shoots enqueue 4 rows in `image_jobs`, execute in Next.js `after()` background callbacks, and recover via a 5-minute Vercel Cron (`/api/admin/openai-jobs`).
- **Ledger-Based Credit Accounting:** Credits are never stored as a mutable balance column; balance is computed transactionally as `SUM(completed credit_transactions) + SUM(credit_grants) - SUM(credit_usages)` (`src/lib/billing-queries.ts`).
- **Presigned Direct-to-R2 Uploads:** Reference photos bypass serverless payload limits by signing a short-lived R2 `PUT` URL, uploading directly from the browser, then finalizing and normalizing via `sharp` on the server.

## Layers

**Edge / Routing Layer:**
- Purpose: Normalize hostnames (`familyshoot.ai` vs `familyshoot.com`) and resolve URL locale prefixes into an internal request header without duplicating App Router route trees.
- Location: `src/proxy.ts`, `next.config.ts`
- Contains: Host redirects/rewrites, locale prefix stripping, security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Permissions-Policy`, `X-Robots-Tag` on `/share/*`).
- Depends on: `src/lib/i18n/locales.ts`
- Used by: Every incoming HTTP request matching `config.matcher`.

**Presentation Layer (Server & Client Components):**
- Purpose: Render marketing/SEO pages, authenticated Studio pages, public share pages, and Admin views.
- Location: `src/app/**` (pages/layouts) and `src/components/**` (UI modules grouped by domain: `studio`, `landing`, `billing`, `auth`, `admin`, `blog`, `i18n`, `motion`, `share`, `ui`).
- Contains: React Server Components for initial data loading and `"use client"` interactive boards/dialogs.
- Depends on: `src/lib/*-queries.ts`, `src/data/*`, `src/lib/auth-client.ts`, `next-intl`.
- Used by: End users via browser.

**HTTP / API & Protocol Layer:**
- Purpose: Expose JSON REST endpoints, binary image/ZIP streams, Stripe webhooks, OAuth 2.1 endpoints, and Streamable HTTP MCP transport.
- Location: `src/app/api/**`, `src/app/oauth/**`, `src/app/.well-known/**`, `src/app/cli/authorize/route.ts`
- Contains: Request authentication, rate limiting (`src/lib/request-limits.ts`), Zod payload validation, and HTTP status mapping.
- Depends on: Domain & Query Services Layer, `src/lib/auth-helpers.ts`, `src/lib/temp-roster.ts`.
- Used by: Client components, Stripe webhooks, Vercel Crons, MCP clients, and `cli/familyshoot.mjs`.

**Domain & Query Services Layer:**
- Purpose: Encapsulate business rules, transactional DB writes, prompt engineering, theme catalogs, credit accounting, and provider orchestration.
- Location: `src/lib/*-queries.ts`, `src/lib/prompts.ts`, `src/lib/themes.ts`, `src/lib/theme-catalog.ts`, `src/lib/vibe-*.ts`, `src/lib/pricing-packs.ts`, `src/lib/agent-reports.ts`, `src/lib/mcp-server.ts`, `src/lib/mcp-oauth.ts`
- Contains: Pure domain functions and Drizzle database transactions.
- Depends on: Data & Infrastructure Layer (`src/lib/db.ts`, `src/lib/storage.ts`, `src/lib/replicate/*`, `src/lib/openai/*`, `src/lib/stripe.ts`).
- Used by: Route Handlers, Server Components, and operational scripts in `scripts/`.

**Data & Infrastructure Layer:**
- Purpose: Manage database schema/connections, object storage, external AI SDKs, payment SDK, rate limiting, and email delivery.
- Location: `db/schema.ts`, `db/auth-schema.ts`, `src/lib/db.ts`, `src/lib/storage.ts`, `src/lib/stripe.ts`, `src/lib/replicate/*`, `src/lib/openai/*`, `src/lib/providers/*`, `src/lib/auth-email.ts`
- Contains: Drizzle table definitions, S3/R2 client, Replicate/OpenAI/Stripe clients, Upstash Redis REST rate limiter with in-memory fallback.
- Depends on: Environment variables and external services.
- Used by: Domain & Query Services Layer.

## Data Flow

### Primary Request Path: Family Photoshoot Generation

1. **Roster & Photo Upload:** Visitor (signed-in or anonymous via `fs_temp_roster` cookie in `src/lib/temp-roster.ts`) creates people via `POST /api/roster/people` and requests a presigned R2 URL via `POST /api/upload/sign` (`src/app/api/upload/sign/route.ts`).
2. **Direct R2 Upload & Normalization:** Browser `PUT`s the raw image to `tmp/uploads/<userId>/<id>`, then calls `POST /api/upload/finalize` (`src/app/api/upload/finalize/route.ts`), which validates size (<= 20MB), decodes via `sharp` (rejecting unsupported formats), strips EXIF, resizes to <= 2048px, writes to `uploads/<personId>/<file>.jpg`, inserts into `photos`, and deletes the temp object in `after()`.
3. **Shoot Launch:** Authenticated user submits subjects, theme/vibe, output type (`photoshoot` or `card`), and options to `POST /api/generate` (`src/app/api/generate/route.ts`). Rate limit (2/min) is checked via `src/lib/request-limits.ts`.
4. **Credit / Preview Gate & Dispatch:** `startGeneration()` (`src/lib/generate-queries.ts`) validates inputs with Zod, resolves model & generation method from `app_settings`, atomically records a `credit_usages` row (or sets `freePreview: true` guarded by partial unique index `generations_user_free_preview_once_idx`), builds 4 variant prompts (`src/lib/prompts.ts`, `src/lib/theme-variations.ts`), and dispatches:
   - **Replicate path:** Calls `createGenerationPredictions()` / `createReferencePredictions()` (`src/lib/replicate/generate.ts`) and saves prediction slot JSON to `generations.replicatePredictionIds`.
   - **OpenAI direct path:** Calls `enqueueOpenAIJobs()` (`src/lib/openai/jobs.ts`) to copy references and insert 4 `image_jobs` rows, then triggers `scheduleOpenAIJobs()` inside Next.js `after()`.
5. **Polling & Reconciliation:** `GenerationBoard` (`src/components/studio/GenerationBoard.tsx`) polls `GET /api/generate/[id]` (`src/app/api/generate/[id]/route.ts`), which calls `getGenerationState()` (`src/lib/generate-queries.ts`) to check prediction/job status, download completed images into R2 (`generations/<id>/<file>`), insert `images` rows, retry failed slots once, or mark the shoot `done`/`error` (auto-refunding credits if fewer than 4 OpenAI outputs succeed or all slots fail).
6. **Delivery & Watermarking:** Browser loads images via `GET /api/images/[id]` (`src/app/api/images/[id]/route.ts`), which verifies ownership and retention cutoff, fetches from R2, and dynamically overlays a watermark (`src/lib/watermark.ts`) if `generation.freePreview && !creditUsageId`.

### Secondary Flow: Stripe Checkout, Webhook Fulfillment & Preview Unlock

1. Client calls `POST /api/stripe/checkout` (`src/app/api/stripe/checkout/route.ts`) with pack/plan/gift metadata (and optional `unlockGenerationId`).
2. Stripe redirects user to Checkout and posts signed events to `POST /api/stripe/webhook` (`src/app/api/stripe/webhook/route.ts`).
3. Webhook verifies signature via `stripe.webhooks.constructEventAsync`, then idempotently inserts `credit_transactions` (unique on `stripeCheckoutSessionId` and `stripeEventId`), `gift_codes`, or upserts `subscriptions`.
4. If `unlockGenerationId` is present on Checkout metadata, webhook calls `unlockPreviewGeneration()` (`src/lib/generate-queries.ts`) to consume 1 credit and remove the watermark gate from that free preview.

### Secondary Flow: Remote MCP & CLI Read-Only Analytics

1. **MCP Clients:** Discover OAuth metadata at `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server`, dynamically register at `/oauth/register`, complete PKCE consent at `/oauth/authorize` -> `/oauth/token`, and call Streamable HTTP JSON-RPC at `POST /api/mcp` (`src/app/api/mcp/route.ts` -> `src/lib/mcp-server.ts`).
2. **CLI (`cli/familyshoot.mjs`):** Opens `/cli/authorize` with PKCE, exchanges code at `POST /api/agent/auth/token`, and queries `GET /api/agent/reports/[report]`.
3. Both paths verify admin role + active token and delegate to `buildReport()` (`src/lib/agent-reports.ts`), which returns strictly aggregate, privacy-safe product metrics.

**State Management:**
- **Server State:** Postgres via Drizzle ORM; per-request deduplication via React `cache()` in `src/lib/auth-helpers.ts` (`getCurrentSession`) and `src/lib/billing-queries.ts` (`getCreditBalance`, `getCurrentSubscription`).
- **Client State:** Local React component state (`useState`/`useEffect`) with polling for active generations/refinements; pre-signin studio intent persisted in `sessionStorage`/`localStorage` via `src/lib/studio-intent.ts` and `src/lib/checkout-intent.ts`. No Redux/Zustand store.

## Key Abstractions

**Lazy Database Proxy (`db`):**
- Purpose: Defers PostgreSQL connection pool initialization until the first query executes, preventing connection exhaustion during Next.js build-time static analysis.
- Examples: `src/lib/db.ts`
- Pattern: ES `Proxy` wrapping a `globalThis.__db` singleton with `postgres(url, { prepare: false })`.

**Model Catalog (`MODEL_CATALOG` & `MODELS`):**
- Purpose: Central registry mapping internal model IDs (e.g., `gpt-image-2`, `nano-banana-3`, `openai-sunburst-medium`) to Replicate slugs or direct OpenAI models, quality tiers, aspect ratio support, and cost labels.
- Examples: `src/lib/replicate/models.ts`
- Pattern: Typed lookup table driving both runtime dispatch and admin UI pickers.

**Theme & Vibe Catalog (`THEMES`, `VIBES`, `CARDS`, `STYLES`):**
- Purpose: Separates prompt-engineering definitions (`src/lib/themes.ts`, `src/lib/theme-variations.ts`, `src/lib/card-art-styles.ts`) from SEO/marketing metadata (`src/data/vibes.ts`, `src/data/cards.ts`, `src/data/styles.ts`, `src/data/occasion-pages.ts`).
- Examples: `src/lib/themes.ts`, `src/lib/theme-catalog.ts`, `src/data/vibes.ts`
- Pattern: Static TypeScript registries indexed by slug/id, combined with runtime popularity ranking (`src/lib/homepage-theme-ranking.ts`).

**Provider Fallback Wrapper (`runRefine`, `runUpscale`):**
- Purpose: Routes refinement and upscaling to Replicate in production or `MockProvider` in local development when `MOCK_MODE=1` or `REPLICATE_API_TOKEN` is unset.
- Examples: `src/lib/providers/index.ts`, `src/lib/providers/mock.ts`, `src/lib/providers/types.ts`, `src/lib/runtime-flags.ts`
- Pattern: Strategy / Adapter pattern.

**Safe Path Revalidation (`safeRevalidatePath`):**
- Purpose: Allows `src/lib/*-queries.ts` functions to be called from both Next.js request handlers and standalone Node CLI/maintenance scripts (`scripts/*.mjs`) without throwing missing static-generation-store errors.
- Examples: `src/lib/revalidate.ts`
- Pattern: Wrapper around `next/cache`'s `revalidatePath`.

## Entry Points

**Web Request Proxy:**
- Location: `src/proxy.ts`
- Triggers: Every non-static HTTP request.
- Responsibilities: Host routing (`familyshoot.ai` -> `/cards`), locale prefix stripping, `x-familyshoot-locale` header injection.

**Marketing Homepage & Studio Entry:**
- Location: `src/app/page.tsx`, `src/app/studio/page.tsx` (redirects to `/studio/roster`), `src/app/studio/layout.tsx`
- Triggers: Browser navigation.
- Responsibilities: Render localized landing experience or authenticated Studio shell with credit badge and stepper.

**Auth Handler:**
- Location: `src/app/api/auth/[...all]/route.ts`
- Triggers: Sign-in, OTP verification, Google OAuth callbacks, session checks, admin impersonation.
- Responsibilities: Delegates to Better Auth (`toNextJsHandler(auth)`).

**Vercel Cron Workers:**
- Location: `src/app/api/admin/openai-jobs/route.ts` (`*/5 * * * *`), `src/app/api/admin/cleanup-expired/route.ts` (`0 7 * * *`) configured in `vercel.json`
- Triggers: Scheduled Vercel Cron requests authenticated with `Bearer ${CRON_SECRET}` (or admin session).
- Responsibilities: Recover stalled OpenAI image jobs and purge expired R2/DB studio assets in `after()`.

**Remote MCP Server:**
- Location: `src/app/api/mcp/route.ts`
- Triggers: External AI agents (Claude, ChatGPT, etc.) using Streamable HTTP MCP transport.
- Responsibilities: OAuth 2.1 Bearer verification, CORS/origin checks, Postgres-backed rate limiting, and dispatching 9 read-only analytics tools.

**Standalone Analytics CLI:**
- Location: `cli/familyshoot.mjs`
- Triggers: `familyshoot <command>` invoked by an operator or local agent.
- Responsibilities: Browser PKCE login, local credential storage, and formatted/JSON output for aggregate reports.

## Architectural Constraints

- **Node.js Runtime for Media & AI:** All image upload, generation, refinement, upscale, export, webhook, and MCP routes explicitly declare `export const runtime = "nodejs"` (and `maxDuration = 300` for AI/cron routes) because `sharp`, `archiver`, `postgres`, and `@aws-sdk/client-s3` require Node APIs. `next.config.ts` marks `sharp` in `serverExternalPackages`.
- **Serverless Connection Pooling:** `src/lib/db.ts` configures `postgres` with `prepare: false` (required for PgBouncer/transaction poolers) and lazy connection creation via `Proxy`.
- **Module-Level Singletons & Global State:**
  - `src/lib/db.ts`: `globalThis.__sql` and `globalThis.__db` cache the Postgres pool across dev HMR reloads.
  - `src/lib/storage.ts`: `cachedClient` caches the S3/R2 `S3Client`.
  - `src/lib/replicate/client.ts`: `cachedClient` caches the Replicate SDK client.
  - `src/lib/request-limits.ts`: `attempts` `Map<string, number[]>` holds in-memory rate-limit timestamps as a fallback when Upstash Redis env vars are absent (per-instance only in serverless).
- **Eager Env Validation on Specific Modules:** `src/lib/auth.ts` and `src/lib/stripe.ts` throw at import time if `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, or `STRIPE_SECRET_KEY` are missing, unlike `src/lib/db.ts` and `src/lib/storage.ts` which validate lazily on first use.
- **No Circular Dependencies Observed:** Dependencies flow strictly downward: `src/app/**` -> `src/components/**` & `src/lib/*-queries.ts` -> `src/lib/{db,storage,replicate,openai,stripe}` -> `db/schema.ts`.
- **Strict Node Version Gate:** `package.json` enforces `node >=24.22.1 <25` via `scripts/check-node-version.mjs` in `predev`, `prebuild`, and `prestart`.

## Anti-Patterns

### Bypassing Presigned Uploads for Large Images

**What happens:** Sending raw multi-megabyte phone photos directly through a Next.js API route body (`multipart/form-data`) hits Vercel's request payload limits and ties up serverless memory.
**Why it's wrong:** Uploads fail on large iPhone/HEIC photos and bypass the temporary-prefix ownership isolation model.
**Do this instead:** Follow the two-step presigned flow in `src/app/api/upload/sign/route.ts` and `src/app/api/upload/finalize/route.ts` (client helper in `src/lib/upload-client.ts`): sign a `tmp/uploads/<userId>/*` R2 PUT URL, upload directly from the browser, then finalize and normalize with `sharp`.

### Mutating Credits Outside the Ledger Tables

**What happens:** Adding a cached `credits` integer column on `user` or updating balances in place without recording `credit_transactions`, `credit_grants`, or `credit_usages`.
**Why it's wrong:** Breaks idempotency against duplicate Stripe webhook deliveries, refund tracking, and automatic refunds on failed generations.
**Do this instead:** Compute balances via `getCreditBalanceWithReader()` in `src/lib/billing-queries.ts` inside a Postgres transaction, and record debits/refunds by inserting or deleting `credit_usages` keyed by `generationId`.

### Calling `next/cache`'s `revalidatePath` Directly in `src/lib/*-queries.ts`

**What happens:** Importing `revalidatePath` directly from `next/cache` in shared query/service modules causes `Invariant: static generation store missing` crashes when those modules are reused by tests or maintenance scripts in `scripts/`.
**Why it's wrong:** Breaks scriptability and PGlite unit tests.
**Do this instead:** Import `safeRevalidatePath as revalidatePath` from `src/lib/revalidate.ts`.

### Eagerly Instantiating SDK Clients at Module Top Level

**What happens:** Calling `new Stripe(...)` or throwing on missing env vars at module load (as currently happens in `src/lib/stripe.ts` and `src/lib/auth.ts`) prevents importing those modules in build workers or isolated tests without full production env configuration.
**Why it's wrong:** Couples static imports to runtime secrets and makes isolated testing harder.
**Do this instead:** Use lazy initialization on first call, as implemented in `src/lib/db.ts`, `src/lib/storage.ts`, and `src/lib/replicate/client.ts`.

## Error Handling

**Strategy:** Typed domain errors in `src/lib/` translated to structured JSON (`{ error: string, ... }`) and semantic HTTP status codes (`400`, `401`, `402`, `403`, `404`, `413`, `415`, `429`, `500`, `502`, `503`) at the Route Handler boundary.

**Patterns:**
- **Public-Safe AI Errors:** `GenerationProviderError` and `toPublicGenerationFailure()` in `src/lib/generation-errors.ts` sanitize upstream Replicate/OpenAI errors before persisting `generations.errorMessage` or returning `503` to clients.
- **Transactional Rollback & Credit Refund:** `markGenerationErrorAndRefundCredit()` (`src/lib/generate-queries.ts`) and `settleOpenAIGeneration()` (`src/lib/openai/jobs.ts`) delete the `credit_usages` row inside a `FOR UPDATE` transaction if a shoot fails or produces fewer than 4 OpenAI outputs.
- **Admin Route Obscurity:** `src/app/admin/layout.tsx` calls `notFound()` (404) instead of redirecting unauthenticated/non-admin users so the admin panel path is not leaked.
- **Non-Blocking Background Cleanup:** `after()` from `next/server` wraps non-critical side effects (welcome emails in `src/lib/auth.ts`, deleting `tmp/` R2 objects in `src/app/api/upload/finalize/route.ts`, cron job execution) with `.catch()` logging.

## Cross-Cutting Concerns

**Logging:** Standard `console.error` / `console.warn` (structured for Vercel runtime logs). No external APM/error-tracking SDK (e.g., Sentry) is wired into the codebase.

**Validation:** Zod v4 (`zod`) schemas validate API JSON payloads (`src/app/api/**`), generation inputs (`src/lib/generate-queries.ts`), OpenAI job payloads (`src/lib/openai/image-input.ts`), and MCP tool arguments (`src/lib/mcp-server.ts`). Image file types are verified by `sharp` decode rather than trusting browser `Content-Type` headers (`src/lib/storage.ts`).

**Authentication:**
- Web/Studio routes use Better Auth session cookies via memoized `getCurrentSession()` / `getCurrentUser()` (`src/lib/auth-helpers.ts`).
- Guest roster endpoints fall back to HMAC-signed `fs_temp_roster` cookies (`src/lib/temp-roster.ts`).
- Admin UI/API checks `isAdmin()` / `requireAdmin()` against Better Auth's comma-separated `user.role` field.
- Cron endpoints accept `Authorization: Bearer ${CRON_SECRET}` or an admin session.
- Agent/CLI and MCP endpoints use hashed Bearer tokens (`agent_tokens`, `mcp_tokens`) validated via `src/lib/agent-access.ts` and `src/lib/mcp-oauth.ts`.

---

*Architecture analysis: 2026-12-10*
