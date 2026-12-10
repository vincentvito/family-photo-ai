---
last_mapped_commit: 2a9357d252550e3db642c78ebf62180f02d1066f
last_mapped_at: 2026-12-10
---
# Codebase Concerns

**Analysis Date:** 2026-12-10

## Tech Debt

**Monolithic Source Modules:**
- Issue: Core domain logic, catalogs, and UI views are concentrated in a few oversized files that mix data, prompt/business logic, and rendering.
- Files: `src/lib/themes.ts` (3,545 lines), `src/data/vibes.ts` (1,825 lines), `src/components/studio/ThemeBoard.tsx` (1,796 lines), `src/app/admin/page.tsx` (1,347 lines), `src/lib/generate-queries.ts` (1,292 lines), `src/lib/admin-queries.ts` (908 lines), `src/lib/replicate/generate.ts` (883 lines).
- Impact: High cognitive load, frequent merge conflicts when adding vibes or studio features, and difficult unit testing of isolated behaviors.
- Fix approach: Split `src/lib/themes.ts` by category/concern, extract `ThemeBoard.tsx` and `src/app/admin/page.tsx` into focused subcomponents, and separate `src/lib/generate-queries.ts` into credit/ledger, launch/dispatch, and reconciliation modules.

**Duplicated Rate-Limiting Implementation:**
- Issue: Gift code redemption maintains its own local in-memory `Map` (`redeemAttempts`) instead of using the shared Upstash-backed `isRateLimited` helper.
- Files: `src/app/api/gifts/redeem/route.ts`, `src/lib/request-limits.ts`.
- Impact: Gift code brute-force throttling does not share state across Vercel serverless instances, even when Upstash Redis is configured.
- Fix approach: Replace `isRedeemRateLimited` in `src/app/api/gifts/redeem/route.ts` with `isRateLimited` from `src/lib/request-limits.ts`.

**Hardcoded Admin Role-Manager Email:**
- Issue: Permission to grant or revoke admin roles is gated by a hardcoded personal email address in application source code (`ROLE_MANAGER_EMAILS`).
- Files: `src/app/api/admin/users/role/route.ts`.
- Impact: Changing role managers requires a code deploy and couples production authorization to a single personal email.
- Fix approach: Move role-manager configuration to an environment variable (e.g., `ADMIN_ROLE_MANAGER_EMAILS`) or a dedicated permission/superadmin role in the database.

**Inconsistent API Error Status Codes:**
- Issue: Route handlers catch all non-provider exceptions—including Zod validation errors and domain errors such as "Image not found" or "Pick a valid vibe."—and return HTTP `500` with raw `err.message`.
- Files: `src/app/api/generate/route.ts`, `src/app/api/refine/route.ts`, `src/app/api/upload/finalize/route.ts`.
- Impact: Client errors inflate 5xx error rates, obscure real server failures in logs/monitoring, and expose raw Zod JSON issue dumps to clients.
- Fix approach: Introduce typed domain error classes (or check `err instanceof z.ZodError`) and map them cleanly to `400`, `403`, `404`, and `409` responses.

**Legacy Schema Naming & Migration Workarounds:**
- Issue: `creditTransactions.stripeCheckoutSessionId` stores both Checkout Session IDs and Invoice IDs for subscription renewals (`stripeFulfillmentKind: "invoice"`), and `getDefaultGenerationMethod` contains a Postgres `42703` missing-column catch for migration 0017.
- Files: `db/schema.ts`, `src/app/api/stripe/webhook/route.ts`, `src/lib/admin-queries.ts`.
- Impact: Misleading column semantics increase risk of webhook idempotency bugs; dead migration fallbacks mask genuine schema drift.
- Fix approach: Document or rename fulfillment reference columns in a planned migration and remove the `42703` fallback once all environments are past migration 0017.

**ESLint Rule Suppressions:**
- Issue: Roughly 18 components suppress `@next/next/no-img-element`, and `FaceCropDialog` suppresses `react-hooks/set-state-in-effect` twice.
- Files: `src/components/studio/FaceCropDialog.tsx`, `src/components/studio/ThemeBoard.tsx`, `src/components/studio/RefineStage.tsx`, `src/components/studio/GenerationBoard.tsx`, `src/components/studio/AlbumGrid.tsx`.
- Impact: Synchronous `setState` in effects causes extra render passes; raw `<img>` tags bypass Next.js image optimization where applicable (though required for authenticated `/api/images/[id]` routes).
- Fix approach: Refactor `FaceCropDialog.tsx` state resets to key-based remounting or derived state rather than effects.

## Known Bugs

**ZIP Filename Collisions on Album Export:**
- Symptoms: Exporting an album with images from multiple generations can produce duplicate or overwritten entries in `family-album.zip`.
- Files: `src/app/api/export/album/route.ts`.
- Trigger: `archive.append(buf, { name: image.fileName })` writes flat filenames into the ZIP root without scoping by generation ID or deduplicating names.
- Workaround: None; prefix entry names with `${image.generationId}-${image.fileName}` or an index counter.

**Concurrent Refines Can Burn Paid Provider Calls and Orphan R2 Objects:**
- Symptoms: Two simultaneous refine requests for the same image at `refinesMax - 1` both execute Replicate/OpenAI image generation and upload to R2; the second request then fails on the post-write cap check, leaving an unreferenced R2 object and wasting provider spend.
- Files: `src/lib/refine-queries.ts` (lines 297–360).
- Trigger: Rapid double-submission or two concurrent `POST /api/refine` requests for the same root image.
- Workaround: Rate limit (`REFINES_PER_MINUTE = 2`) reduces frequency but does not prevent 2 concurrent requests; reserve a slot or track pending refines under the advisory lock before calling the provider, and delete the uploaded R2 object if the transaction aborts.

**Partial Stripe Refunds Ignored:**
- Symptoms: Issuing a partial refund in Stripe leaves the user's `credit_transactions` row in `completed` status and never adjusts credit balance or gift status.
- Files: `src/app/api/stripe/webhook/route.ts` (lines 51–64).
- Trigger: `handleChargeRefunded` returns early whenever `charge.amount_refunded !== charge.amount`.
- Workaround: Manual admin credit adjustment via `/api/admin/credits`.

**Abandoned `tmp/uploads/` R2 Objects Never Cleaned Up:**
- Symptoms: If a client requests a presigned PUT URL, uploads a file to `tmp/uploads/<userId>/<id>`, and closes the tab before calling `/api/upload/finalize`, the object remains in R2 indefinitely.
- Files: `src/app/api/upload/sign/route.ts`, `src/app/api/upload/finalize/route.ts`, `src/lib/cleanup-expired.ts`.
- Trigger: Any interrupted browser upload between sign and finalize.
- Workaround: Configure an R2 bucket lifecycle rule to expire `tmp/` objects after 24 hours, or add `tmp/` prefix cleanup to `cleanupExpiredStudio`.

## Security Considerations

**Spoofable Client IP Header in Rate Limiting:**
- Risk: Any client can forge the `cf-connecting-ip` HTTP header to bypass IP-keyed rate limits when deployed on Vercel (which does not strip or set Cloudflare headers unless proxied through Cloudflare).
- Files: `src/lib/request-limits.ts` (lines 5–11).
- Current mitigation: Falls back to `x-forwarded-for`.
- Recommendations: Prefer Vercel's trusted `x-vercel-forwarded-for` / `x-real-ip` header when hosted on Vercel, or only trust `cf-connecting-ip` when explicitly configured behind Cloudflare.

**Unconstrained Presigned R2 PUT URLs & Missing Signed-In Upload Rate Limits:**
- Risk: `getSignedPutUrl` does not bind `ContentLength`, allowing a client with a valid presigned URL to upload arbitrarily large objects (gigabytes) directly to R2 before `/api/upload/finalize` ever checks `MAX_BYTES` (20 MB). Additionally, `/api/upload/sign` and `/api/upload/finalize` only rate-limit temporary (anonymous) rosters, not signed-in users.
- Files: `src/lib/storage.ts` (lines 264–275), `src/app/api/upload/sign/route.ts`, `src/app/api/upload/finalize/route.ts`.
- Current mitigation: Finalize checks `getStoredObjectSize` and deletes files > 20 MB; `tempKey` prefix is checked against `owner.userId`.
- Recommendations: Pass exact client-declared `ContentLength` (capped at `MAX_BYTES`) into `PutObjectCommand` when signing, apply rate limiting to authenticated users as well, validate `tempKey` with a strict regex, and enforce an R2 lifecycle expiration on `tmp/uploads/`.

**Non-Timing-Safe `CRON_SECRET` Comparison:**
- Risk: Both cron endpoints verify `CRON_SECRET` using plain `===` string equality instead of constant-time comparison.
- Files: `src/app/api/admin/openai-jobs/route.ts`, `src/app/api/admin/cleanup-expired/route.ts`.
- Current mitigation: Requires `Bearer <secret>` header or admin session.
- Recommendations: Use `crypto.timingSafeEqual` (as already implemented in `src/lib/temp-roster.ts` and `src/lib/mcp-oauth.ts`).

**No Global Content-Security-Policy (CSP) Header:**
- Risk: `next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`, but does not configure a global `Content-Security-Policy`. Several pages use `dangerouslySetInnerHTML` for JSON-LD scripts (`JSON.stringify` without escaping `<` / `</script>`).
- Files: `next.config.ts`, `src/app/layout.tsx`, `src/app/blog/[slug]/page.tsx`, `src/app/[slug]/_components/JsonLd.tsx`, `src/app/best-family-photo-prompts/page.tsx`.
- Current mitigation: JSON-LD payloads come mostly from static/CMS data; `authorizationCsp` is applied on OAuth consent pages.
- Recommendations: Escape `<` as `\u003c` in all JSON-LD `JSON.stringify` outputs and add a baseline CSP header in `next.config.ts`.

**Missing Foreign Keys to `authUser.id` on Domain Tables:**
- Risk: `people`, `generations`, `albums`, `imageShares`, `creditTransactions`, `subscriptions`, `creditUsages`, `creditGrants`, and `giftCodes` store `userId` as plain `text` without a foreign-key constraint referencing `db/auth-schema.ts` (`user.id`).
- Files: `db/schema.ts`.
- Current mitigation: Application queries scope by `userId`.
- Recommendations: Add foreign keys (with `onDelete: "cascade"` or `"restrict"` as appropriate) to prevent orphaned records if users are deleted, and review `creditUsages.generationId` (which currently lacks an explicit `onDelete` action).

## Performance Bottlenecks

**Missing Database Indexes on Core Foreign Keys and Filter Columns:**
- Problem: Every studio page load, roster fetch, generation poll, credit balance calculation, and album query performs sequential scans on core tables as row counts grow.
- Files: `db/schema.ts`, `src/lib/billing-queries.ts`, `src/lib/generate-queries.ts`.
- Cause: No indexes exist on `people.userId`, `photos.personId`, `generations.userId` (only a partial unique index for free previews), `generations.status`/`createdAt`, `images.generationId`, `images.rootImageId`, `refinementHistory.rootImageId`, `creditTransactions.userId`, `creditUsages.userId`, or `creditGrants.userId`.
- Improvement path: Add B-tree indexes for all `userId` columns, `photos(person_id)`, `images(generation_id)`, `images(generation_id, root_image_id)`, `refinement_history(root_image_id)`, and `generations(user_id, created_at DESC)`.

**Uncached Full-History Stripe API Pagination on Admin Page Load:**
- Problem: Loading `/admin` triggers live Stripe API calls fetching up to 10,000 balance transactions across 12 weeks (`autoPagingToArray({ limit: 10_000 })`) on every request.
- Files: `src/lib/stripe-admin-analytics.ts` (lines 58–64), `src/app/admin/page.tsx`.
- Cause: No caching layer (`unstable_cache` / Redis / materialized DB summary) wraps `getStripeSalesAnalytics`.
- Improvement path: Cache Stripe sales analytics for 5–15 minutes or aggregate sales from webhook-synced `credit_transactions` with periodic Stripe reconciliation.

**Synchronous 270-Second Polling Inside `/api/refine`:**
- Problem: Each image refinement holds a Node.js serverless function open in a `while` loop polling Replicate every 1.8s for up to 270 seconds (`REGENERATION_TIMEOUT_MS = 270_000`).
- Files: `src/lib/refine-queries.ts` (lines 147–160), `src/app/api/refine/route.ts`.
- Cause: Unlike initial generation (which dispatches asynchronously and polls from the client), refinement blocks the HTTP request until completion.
- Improvement path: Persist pending refinement jobs and return immediately so the client polls status (or use Replicate webhooks), freeing serverless execution time.

**Uncached R2 Proxying and Repeated Sharp Watermarking on Image Reads:**
- Problem: Every image view proxies full binary bytes from R2 through `/api/images/[id]` with `Cache-Control: private, no-store`, performs two sequential DB queries (`photos` then `images`) for generated images, and re-runs Sharp watermarking on every load of a free preview.
- Files: `src/app/api/images/[id]/route.ts`.
- Cause: `no-store` prevents browser caching; watermarked outputs are computed dynamically instead of cached in R2.
- Improvement path: Use `Cache-Control: private, max-age=300` (with ETag or version query param on unlock), cache watermarked previews in R2, or issue short-lived signed R2 GET URLs for unlocked images.

**Sequential R2 Reads Without Bounds in Album ZIP Export:**
- Problem: `/api/export/album` downloads every favorited image from R2 sequentially in a `for` loop with no concurrency, no image-count cap, no rate limit, and no `maxDuration` override.
- Files: `src/app/api/export/album/route.ts`.
- Cause: Sequential `await readStoredImage(key)` per row inside an unthrottled route handler.
- Improvement path: Set `maxDuration`, add rate limiting, fetch R2 objects with bounded concurrency (e.g., 4–6 in flight), and enforce a sensible max-image/size cap.

## Fragile Areas

**Dual-Provider Generation & Recovery Pipeline:**
- Files: `src/lib/generate-queries.ts`, `src/lib/openai/jobs.ts`, `src/lib/replicate/generate.ts`.
- Why fragile: Two completely different execution models coexist—Replicate uses JSON-encoded `replicatePredictionIds` slots reconciled on client poll, while OpenAI uses the `image_jobs` table, Next.js `after()`, and a 5-minute Vercel cron recovery worker. Credit deduction, partial-failure refunds, and reference-photo preservation (`preserveReferenceSelfies` vs `enqueueOpenAIJobs`) are duplicated across both paths.
- Safe modification: Keep credit ledger mutations strictly inside transactions with `pg_advisory_xact_lock` / `for("update")`, and test both Replicate and OpenAI paths whenever changing generation states or prompts.
- Test coverage: `tests/openai-jobs.test.ts` covers OpenAI with PGlite, but `tests/generation-recovery-db.test.ts` is skipped unless `TEST_DATABASE_URL` is provided.

**Background `after()` Execution in Vercel Cron Routes:**
- Files: `src/app/api/admin/openai-jobs/route.ts`, `src/app/api/admin/cleanup-expired/route.ts`.
- Why fragile: Both routes immediately return HTTP `200 { accepted: true }` and defer all work to Next.js `after()`. If the job throws, times out, or is terminated by Vercel, the cron scheduler still records HTTP 200 success and provides no failure visibility beyond `console.error`.
- Safe modification: Monitor server logs or emit structured error telemetry/alerting inside the `catch` blocks, or await bounded batches directly when feasible.
- Test coverage: No tests cover the cron route handlers or `cleanupExpiredStudio`.

**Stripe Subscription & Credit Ledger Coupling:**
- Files: `src/app/api/stripe/webhook/route.ts`, `src/lib/billing-queries.ts`, `src/lib/generate-queries.ts`.
- Why fragile: Initial Pro credits are granted on `checkout.session.completed`, while `invoice.payment_succeeded` skips `billing_reason === "subscription_create"`. If a subscription is created outside Checkout (e.g., Stripe Dashboard) or `checkout.session.completed` misses metadata, initial credits are silently skipped. Credit balance is recomputed on the fly across 3 tables (`credit_transactions`, `credit_grants`, `credit_usages`), and `resolvePackTierForNextCredit` FIFO-walks all historical purchases/grants on every shoot.
- Safe modification: Always verify idempotency keys (`stripeCheckoutSessionId`, `stripeEventId`) and test full Checkout + renewal + refund lifecycles before changing billing logic.
- Test coverage: `tests/checkout-flow.test.ts` tests checkout helpers, but `src/app/api/stripe/webhook/route.ts` has no direct integration test.

## Scaling Limits

**Daily Cleanup Cron Scales O(All Historical Expired Generations):**
- Current capacity: Works while total historical expired generations remain in the low hundreds.
- Limit: `cleanupExpiredStudio` never deletes expired `generations` rows or marks their R2 storage as purged. Every daily run re-selects *all* expired generations and *all* their images in history, passes all IDs into `inArray(...)` (Postgres hard limit: 65,535 bind parameters), and launches an unbounded `Promise.all` of R2 `ListObjectsV2` + `DeleteObjects` requests.
- Scaling path: Add a `storagePurgedAt` timestamp column (or index) on `generations`, query only `WHERE storage_purged_at IS NULL` in bounded batches (e.g., 100 per run) with bounded concurrency, and mark rows purged after R2 deletion succeeds.

**OpenAI Queue Recovery Throughput Cap:**
- Current capacity: `processPendingOpenAIShoots` processes `.limit(2)` shoots per 5-minute cron invocation (max 24 recovered shoots/hour).
- Limit: During an OpenAI outage or Vercel worker interruption affecting >10 shoots, users will experience multi-hour delays before stale shoots are recovered or refunded.
- Scaling path: Increase batch size or trigger follow-up recovery waves while remaining within Vercel's 300s `maxDuration`.

**Postgres Connection Pool Size in Serverless:**
- Current capacity: `src/lib/db.ts` defaults to `DATABASE_POOL_MAX ?? 20` connections per serverless instance.
- Limit: Under concurrent traffic spikes across multiple Vercel Lambda instances, 20 connections per instance can rapidly exhaust Postgres/PgBouncer connection limits.
- Scaling path: Set `DATABASE_POOL_MAX` to a low value (e.g., `2`–`5`) in production behind a transaction pooler (PgBouncer/Supavisor).

**Unbounded In-Memory Rate-Limit Maps:**
- Current capacity: Low-to-moderate traffic on short-lived serverless instances.
- Limit: Both `attempts` in `src/lib/request-limits.ts` and `redeemAttempts` in `src/app/api/gifts/redeem/route.ts` never delete expired keys from the `Map`, leaking memory over the lifetime of warm instances.
- Scaling path: Require Upstash Redis in production and add periodic/LRU eviction for the in-memory fallback.

## Dependencies at Risk

**`@rolino/nextjs-blog` Prerelease Pin:**
- Risk: Pinned to exact beta version `0.5.0-beta.0` in `package.json`, used for remote blog fetching (`src/lib/rolino-blog.ts`) and webhook revalidation (`src/app/api/rolino/revalidate/route.ts`).
- Impact: Breaking API changes, unpatched vulnerabilities, or upstream instability in a prerelease package.
- Migration plan: Upgrade to a stable `>=1.0.0` or non-beta release once published and pin/verify webhook signature handling in `/api/rolino/revalidate`.

**`drizzle-kit` / `esbuild` Advisories & Override Fragility:**
- Risk: `package.json` uses nested `overrides` for `drizzle-kit` (`esbuild: 0.28.2`), `readdir-glob` (`minimatch: 11.0.10`), and `@types/react`. `docs/production-readiness-review.md` notes 4 remaining moderate audit findings in the `drizzle-kit`/`esbuild` chain (also surfaced in `--omit=dev` because `drizzle-kit` is an optional peer of `better-auth`).
- Impact: Dependency upgrades can silently break `drizzle-kit` CLI commands or leave moderate CVEs unpatched.
- Migration plan: Upgrade `drizzle-kit` and `better-auth` when upstream releases drop the vulnerable transitive `esbuild` versions, then remove manual `overrides`.

**Narrow Node.js Engine Constraint:**
- Risk: `package.json` enforces `"node": ">=24.22.1 <25"` via `scripts/check-node-version.mjs` in `predev`, `prebuild`, and `prestart`.
- Impact: Local developer machines or CI/Vercel environments running Node 22 LTS or Node 25+ fail immediately on dev/build/start.
- Migration plan: Keep `.nvmrc`, Vercel Node settings, and `package.json` `engines` synchronized when moving to the next LTS line.

## Missing Critical Features

**No Storage-Purged Tracking on Expired Generations:**
- Problem: `generations` lacks a `storagePurgedAt` column to distinguish already-cleaned expired shoots from newly expired ones.
- Blocks: Safe, constant-time daily retention cleanup as the database grows (`src/lib/cleanup-expired.ts`).

**No Cron Failure Alerting or Dead-Letter Visibility:**
- Problem: Background `after()` cron handlers in `src/app/api/admin/openai-jobs/route.ts` and `src/app/api/admin/cleanup-expired/route.ts` only log to `console.error` and return HTTP 200 to Vercel Cron.
- Blocks: Proactive detection when OpenAI recovery or GDPR/retention cleanup silently fails in production.

**Incomplete Production Readiness Verification for Direct OpenAI Path:**
- Problem: `docs/production-readiness-review.md` notes that live paid shoots, production `OPENAI_API_KEY`/`CRON_SECRET` env setup, and production scheduler recovery have not yet been verified end-to-end.
- Blocks: Safely switching the global default model to direct OpenAI in production.

## Test Coverage Gaps

**Stripe Webhook Processing:**
- What's not tested: Signature verification, `checkout.session.completed` (packs, Pro, gifts, preview unlocks), `invoice.payment_succeeded` renewals, subscription upserts, and `charge.refunded`.
- Files: `src/app/api/stripe/webhook/route.ts`.
- Risk: Regressions can cause missed credit fulfillment, double-crediting, or failed refund reversals.
- Priority: High.

**Gift Code Lifecycle:**
- What's not tested: Gift code generation retry loop, atomic redemption, duplicate redemption rejection, and refund invalidation.
- Files: `src/lib/gift-queries.ts`, `src/app/api/gifts/redeem/route.ts`.
- Risk: Double-redemption or broken gift fulfillment on Stripe webhooks.
- Priority: High.

**Retention & Expired Storage Cleanup:**
- What's not tested: Cutoff calculations for Pro vs standard vs temp rosters, active Pro user preservation, R2 prefix deletion, and `people` deletion.
- Files: `src/lib/cleanup-expired.ts`, `src/app/api/admin/cleanup-expired/route.ts`.
- Risk: Accidental deletion of active Pro users' data or failure to purge expired user photos.
- Priority: High.

**Upload Flow & Temporary Roster Claiming:**
- What's not tested: Presigned URL signing, size/format validation at finalize, `tempKey` ownership checks, HMAC cookie signing/verification, and claiming a temp roster upon sign-in.
- Files: `src/app/api/upload/sign/route.ts`, `src/app/api/upload/finalize/route.ts`, `src/lib/temp-roster.ts`.
- Risk: Broken onboarding uploads or cross-user temp-key access regressions.
- Priority: Medium.

**Image Serving, Public Sharing, and Album Export:**
- What's not tested: Authorization checks on `/api/images/[id]` (owner vs admin vs watermarked preview), public share token revocation/rendering, and ZIP export streaming.
- Files: `src/app/api/images/[id]/route.ts`, `src/app/api/export/album/route.ts`, `src/lib/share-queries.ts`.
- Risk: Authorization regressions, broken downloads, or leaked unwatermarked previews.
- Priority: Medium.

**Conditional Replicate Recovery DB Test & Lack of E2E Suite:**
- What's not tested: `tests/generation-recovery-db.test.ts` is skipped unless `TEST_DATABASE_URL` is configured locally, and there is no Playwright/Cypress E2E suite covering authenticated browser flows (sign-in, roster upload, studio generation, checkout, admin).
- Files: `tests/generation-recovery-db.test.ts`.
- Risk: Replicate recovery regressions and UI integration bugs go undetected in CI.
- Priority: Medium.

---

*Concerns audit: 2026-12-10*
