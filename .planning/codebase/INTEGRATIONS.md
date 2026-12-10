---
last_mapped_commit: 2a9357d252550e3db642c78ebf62180f02d1066f
last_mapped_at: 2026-12-10
---
# External Integrations

**Analysis Date:** 2026-12-10

## APIs & External Services

**AI Image Generation, Refinement & Upscaling:**
- Replicate - Primary multi-model image generation, refinement, and print-ready upscaling (`src/lib/replicate/client.ts`, `src/lib/replicate/models.ts`)
  - SDK/Client: `replicate` (`^1.4.0`), lazily instantiated singleton
  - Auth: `REPLICATE_API_TOKEN`
  - Models used: `google/nano-banana-2`, `google/nano-banana-3`, `google/nano-banana-pro`, `black-forest-labs/flux-3-image`, `openai/gpt-image-2`, `openai/gpt-image-2.5-flare`, `openai/gpt-image-2.5-sunburst`, `philz1337x/clarity-upscaler`, and fallback `nightmareai/real-esrgan`
- OpenAI Images API (Direct) - Direct image generation for `gpt-image-2.5-sunburst` and `gpt-image-2.5-flare` models via `POST https://api.openai.com/v1/images/edits` (`src/lib/openai/images.ts`, `src/lib/openai/jobs.ts`)
  - SDK/Client: Native `fetch` with `FormData` and `AbortSignal.timeout(210_000)` (no OpenAI SDK; no automatic retries to avoid duplicate billing)
  - Auth: `OPENAI_API_KEY` (Bearer token)

**Payments & Billing:**
- Stripe - One-time credit packs, gift codes, Pro monthly subscriptions, Customer Billing Portal, and admin revenue analytics (`src/lib/stripe.ts`, `src/app/api/stripe/*`, `src/lib/stripe-admin-analytics.ts`)
  - SDK/Client: `stripe` (`22.4.0`, API version `2026-07-29.dahlia`)
  - Auth: `STRIPE_SECRET_KEY`
  - Additional config: `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_FAMILYSHOOT_PRO_MONTHLY`, `STRIPE_PORTAL_CONFIGURATION_ID`, `STRIPE_WEBHOOK_ENDPOINT_URL` (used by setup scripts in `scripts/setup-stripe-subscriptions.mjs`)

**Transactional Email:**
- Zoho ZeptoMail - Sends 6-digit authentication OTP codes and founder welcome emails (`src/lib/auth-email.ts`)
  - SDK/Client: Native `fetch` to `https://${ZEPTOMAIL_API_URL}v1.1/email`
  - Auth: `ZEPTO_MAIL_API_KEY` (`Authorization` header), `ZEPTOMAIL_API_URL`, `EMAIL_FROM`, `EMAIL_FROM_NAME`

**Headless CMS / Blog:**
- Rolino Blog - Optional remote blog article delivery and sitemap entries merged with local Markdown posts (`src/lib/rolino-blog.ts`)
  - SDK/Client: `@rolino/nextjs-blog` (`0.5.0-beta.0`)
  - Auth: `ROLINO_URL`, `ROLINO_BLOG_SITE_ID`, `ROLINO_BLOG_DELIVERY_TOKEN`, `ROLINO_BLOG_WEBHOOK_SECRET`
  - Media CDN: `https://media.getrolino.com/blog/**` allowed in `next.config.ts`

**Merchandise Storefront:**
- External FamilyShoot Merch Store (`https://shop.familyshoot.com`) - Optional handoff link and print asset export (`src/lib/merch-store.ts`, `src/lib/merch-export.ts`, `src/components/studio/MerchandiseHandoff.tsx`)
  - Config: `NEXT_PUBLIC_MERCH_STORE_ENABLED`, `NEXT_PUBLIC_MERCH_STORE_ORIGIN` (strictly validated against `https://shop.familyshoot.com`)

**Client-Side Analytics, Feedback & Fonts:**
- Google Analytics (GA4) - Loaded via `next/script` in `src/app/layout.tsx` and `src/components/analytics/GoogleAnalytics.tsx` (hardcoded measurement ID `G-2QKFPB9239`); custom merch events sent via `window.gtag` (`src/lib/analytics/client.ts`)
- FeedbackBasket - In-app feedback widget loaded via `https://feedbackbasket.com/api/widget/script/...` in `src/app/layout.tsx`
- Google Fonts - `Inter` and `Fraunces` loaded via `next/font/google` in `src/app/layout.tsx`

## Data Storage

**Databases:**
- PostgreSQL (custom schema `familyphotoai`)
  - Connection: `DATABASE_URL` (pooled runtime connection, `DATABASE_POOL_MAX` default `20`, `prepare: false`) and `DIRECT_URL` (direct connection preferred by `drizzle-kit` migrations)
  - Client: `drizzle-orm/postgres-js` + `postgres` (`src/lib/db.ts`, `db/schema.ts`, `db/auth-schema.ts`)
  - Test Database: `@electric-sql/pglite` (in-memory/embedded Postgres for `tests/*.test.ts`)

**File Storage:**
- Cloudflare R2 (S3-compatible object storage) - Stores uploaded reference photos (`uploads/<personId>/`), location references (`locations/<userId>/`), generated portraits (`generations/<generationId>/`), and upscaled print assets (`src/lib/storage.ts`)
  - SDK/Client: `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (`region: "auto"`)
  - Auth/Config: `CLOUDFLARE_BUCKET_API`, `CLOUDFLARE_BUCKET_NAME`, `CLOUDFLARE_ACCESS_KEY_ID`, `CLOUDFLARE_SECRET_ACCESS_KEY`, `CLOUDFLARE_PUBLIC_URL`
  - Upload pattern: Browser uploads directly to R2 via 300s presigned PUT URLs issued by `src/app/api/upload/sign/route.ts` and `src/app/api/upload-location/sign/route.ts`

**Caching & Rate Limiting:**
- Upstash Redis (REST API) - Distributed fixed-window rate limiting across serverless instances (`src/lib/request-limits.ts`)
  - SDK/Client: Native `fetch` to `${UPSTASH_REDIS_REST_URL}/pipeline` (`INCR` + `EXPIRE`)
  - Auth: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
  - Fallback: Automatically falls back to an in-memory `Map` when Upstash env vars are unset or requests fail

## Authentication & Identity

**Auth Provider:**
- Better Auth (`better-auth` `^1.7.29`) backed by PostgreSQL via `drizzleAdapter` (`src/lib/auth.ts`, `src/app/api/auth/[...all]/route.ts`, `db/auth-schema.ts`)
  - Passwordless Email OTP (`emailOTP` plugin: 6-digit codes, 5-minute TTL, delivered via ZeptoMail)
  - Google OAuth (`socialProviders.google` when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are both set)
  - Admin RBAC & impersonation (`admin` plugin with `defaultRole: "user"`, `adminRoles: ["admin"]`)
  - Disposable email blocking at user creation via local `disposable-email-domains` list (`src/lib/signup-email-policy.ts`)
  - Session secret & origin: `BETTER_AUTH_SECRET` (>= 32 chars), `BETTER_AUTH_URL` (falls back to `NEXT_PUBLIC_APP_URL`)

**Remote MCP & CLI OAuth:**
- Custom OAuth 2.0 + PKCE authorization server for admin-only remote MCP connectors (e.g., `claude.ai`) and the `familyshoot` CLI (`src/lib/mcp-oauth.ts`, `src/lib/agent-access.ts`, `src/app/oauth/*`, `src/app/.well-known/*`, `src/app/api/mcp/route.ts`, `src/app/api/agent/*`)
  - Tokens, dynamic client registrations, authorization codes, and grants are persisted in Postgres (`mcp_clients`, `mcp_codes`, `mcp_grants`, `mcp_tokens` in `db/schema.ts`)

## Monitoring & Observability

**Error Tracking:**
- None detected (no Sentry, Datadog, or external APM SDK installed)

**Logs:**
- Standard `console.error` / `console.warn` / `console.log` to Vercel serverless function logs

## CI/CD & Deployment

**Hosting:**
- Vercel (`vercel.json`, `.vercelignore`, `scripts/sync-vercel-subscription-env.mjs` using `VERCEL_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_ORG_ID`, `VERCEL_TEAM_ID`)
- Scheduled Vercel Cron jobs defined in `vercel.json`:
  - `*/5 * * * *` → `/api/admin/openai-jobs` (recovers/processes pending OpenAI direct image jobs)
  - `0 7 * * *` → `/api/admin/cleanup-expired` (purges expired R2 images and studio records)
  - Cron auth: `Authorization: Bearer ${CRON_SECRET}` (or admin session)

**CI Pipeline:**
- None detected (no `.github/workflows/` or other CI config files in repo)

## Environment Configuration

**Required env vars (core runtime):**
- Database: `DATABASE_URL`, `DIRECT_URL` (for Drizzle CLI migrations)
- Auth: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (or `NEXT_PUBLIC_APP_URL`)
- Email: `ZEPTOMAIL_API_URL`, `ZEPTO_MAIL_API_KEY`, `EMAIL_FROM`
- Object Storage: `CLOUDFLARE_BUCKET_API`, `CLOUDFLARE_BUCKET_NAME`, `CLOUDFLARE_ACCESS_KEY_ID`, `CLOUDFLARE_SECRET_ACCESS_KEY`, `CLOUDFLARE_PUBLIC_URL`
- Payments: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_FAMILYSHOOT_PRO_MONTHLY`
- AI Providers: `REPLICATE_API_TOKEN`, `OPENAI_API_KEY` (required when OpenAI direct models are enabled)
- Cron: `CRON_SECRET`

**Optional env vars:**
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (Google OAuth)
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (distributed rate limiting)
- `ROLINO_URL`, `ROLINO_BLOG_SITE_ID`, `ROLINO_BLOG_DELIVERY_TOKEN`, `ROLINO_BLOG_WEBHOOK_SECRET` (remote blog)
- `STRIPE_PORTAL_CONFIGURATION_ID`, `STRIPE_WEBHOOK_ENDPOINT_URL`
- `NEXT_PUBLIC_MERCH_STORE_ENABLED`, `NEXT_PUBLIC_MERCH_STORE_ORIGIN`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_OG_IMAGE_URL`
- `FAMILYSHOOT_MCP_ORIGIN`, `FAMILYSHOOT_MCP_ALLOWED_ORIGINS`
- `DATABASE_POOL_MAX`, `EMAIL_FROM_NAME`, `MOCK_MODE`, `NEXT_PUBLIC_MOCK_MODE`, `PROMPT_DEBUG_ONLY`
- Ops/scripts: `VERCEL_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_ORG_ID`, `VERCEL_TEAM_ID`, `FAMILYSHOOT_URL`, `SMOKE_BASE`

**Secrets location:**
- Local development: `.env.local` (gitignored; `.env.example` template present in repo root)
- Production: Vercel project environment variables

## Webhooks & Callbacks

**Incoming:**
- `POST /api/stripe/webhook` (`src/app/api/stripe/webhook/route.ts`) - Verified with `STRIPE_WEBHOOK_SECRET` via `stripe.webhooks.constructEventAsync`; handles `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, and `charge.refunded`
- `POST /api/rolino/revalidate` (`src/app/api/rolino/revalidate/route.ts`) - Signed publication webhook handled by `@rolino/nextjs-blog` (`createRolinoRevalidationHandler`) to revalidate cached blog tags
- `GET/POST /api/auth/[...all]` (`src/app/api/auth/[...all]/route.ts`) - Better Auth handler including Google OAuth callback
- `POST/GET/DELETE/OPTIONS /api/mcp` (`src/app/api/mcp/route.ts`) - Remote MCP Streamable HTTP endpoint authenticated via OAuth 2.0 Bearer tokens

**Outgoing:**
- None (no outbound webhook dispatching; integrations are synchronous/background API calls to Replicate, OpenAI, Stripe, ZeptoMail, Cloudflare R2, Upstash, and Rolino)

---

*Integration audit: 2026-12-10*
