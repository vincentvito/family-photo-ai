---
last_mapped_commit: 2a9357d252550e3db642c78ebf62180f02d1066f
last_mapped_at: 2026-12-10
---
# Codebase Structure

**Analysis Date:** 2026-12-10

## Directory Layout

```text
family-photoshoot-ai/
├── cli/                    # Standalone Node.js read-only analytics CLI (`familyshoot`)
├── content/                # Static editorial content (Markdown blog posts & SEO JSON)
│   ├── blog/               # Local `.md` blog articles
│   └── seo/                # SEO cluster definitions and keyword data
├── db/                     # Drizzle ORM PostgreSQL schema and SQL migrations
│   └── migrations/         # Sequential numbered SQL migrations (`0000_*.sql` .. `0020_*.sql`)
├── docs/                   # Architecture notes, setup guides, production readiness reviews
├── plans/                  # Internal feature/vibe planning markdown docs
├── public/                 # Static public assets (landing images, blog media, icons, samples)
├── scripts/                # Operational & maintenance Node `.mjs` scripts (Stripe, DB, samples)
├── src/                    # Application source code (Next.js App Router + TypeScript)
│   ├── app/                # Next.js App Router pages, layouts, and API/OAuth/MCP route handlers
│   ├── components/         # Domain-grouped React UI components
│   ├── data/               # Static TypeScript catalogs (vibes, cards, styles, prompts, SEO copy)
│   ├── i18n/               # `next-intl` request configuration
│   ├── lib/                # Server/client libraries, DB queries, AI providers, billing, auth, MCP
│   ├── messages/           # Translation JSON dictionaries (`en`, `de`, `es`, `ru`, `uk`)
│   └── proxy.ts            # Next.js 16 request proxy (host routing & locale header injection)
├── tests/                  # Node native test runner (`node --test`) unit & integration tests
├── todo/                   # Launch and marketing campaign checklists
├── drizzle.config.ts       # Drizzle Kit config for `familyphotoai` schema
├── drizzle.auth.config.ts  # Drizzle Kit config for Better Auth schema
├── next.config.ts          # Next.js config (`next-intl` plugin, headers, redirects, `sharp`)
├── package.json            # Dependencies, scripts, and Node 24 engine constraint
├── tsconfig.json           # TypeScript strict config with `@/*` and `@/db/*` path aliases
└── vercel.json             # Vercel Cron schedules (`/api/admin/openai-jobs`, `/api/admin/cleanup-expired`)
```

## Directory Purposes

**`src/app/`:**
- Purpose: Next.js 16 App Router tree containing all web routes, layouts, metadata generators, and HTTP route handlers.
- Contains:
  - Public/SEO pages: `src/app/page.tsx`, `src/app/[slug]/page.tsx`, `src/app/vibes/page.tsx`, `src/app/cards/page.tsx`, `src/app/styles/page.tsx`, `src/app/occasions/page.tsx`, `src/app/trending/page.tsx`, `src/app/gallery/page.tsx`, `src/app/best-family-photo-prompts/page.tsx`, `src/app/birthday-cards/**`, `src/app/blog/**`, `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`.
  - Auth, Checkout & Sharing pages: `src/app/sign-in/page.tsx`, `src/app/checkout/page.tsx`, `src/app/redeem/[code]/page.tsx`, `src/app/share/[token]/page.tsx`.
  - Studio workflow: `src/app/studio/{layout.tsx,page.tsx,roster,output,theme,generate/[id],refine/[imageId],album,gifts,account}`.
  - Admin console: `src/app/admin/{layout.tsx,page.tsx,connectors/route.ts,*.tsx}`.
  - REST API handlers: `src/app/api/{account,admin,agent,album,auth,credits,export,generate,gifts,images,mcp,refine,rolino,roster,share,stripe,upload,upload-location,upscale}/**`.
  - OAuth 2.1 & CLI Auth: `src/app/oauth/{authorize,register,revoke,token}/route.ts`, `src/app/.well-known/**`, `src/app/cli/authorize/route.ts`.
- Key files: `src/app/layout.tsx`, `src/app/studio/layout.tsx`, `src/app/api/generate/route.ts`, `src/app/api/stripe/webhook/route.ts`, `src/app/api/mcp/route.ts`.

**`src/components/`:**
- Purpose: Reusable UI components partitioned by product domain.
- Contains:
  - `src/components/studio/`: Core Studio interactive UI (`RosterGrid.tsx`, `ThemeBoard.tsx`, `GenerationBoard.tsx`, `RefineStage.tsx`, `AlbumGrid.tsx`, `AddPersonDialog.tsx`, `FaceCropDialog.tsx`, `ExportMenu.tsx`, `MerchandiseHandoff.tsx`).
  - `src/components/landing/`: Marketing homepage sections (`Hero.tsx`, `ChristmasHero.tsx`, `BeforeAfter.tsx`, `HowItWorks.tsx`, `Gallery.tsx`, `Pricing.tsx`, `Faq.tsx`, `Nav.tsx`, `Footer.tsx`).
  - `src/components/billing/`: Credit & subscription UI (`CreditBalanceBadge.tsx`, `CreditPackChooser.tsx`, `CreditPurchaseDialog.tsx`, `CheckoutButton.tsx`, `GiftCheckoutForm.tsx`, `PreviewPurchasePanel.tsx`).
  - `src/components/auth/`: Sign-in & account UI (`OtpSignInForm.tsx`, `AccountMenu.tsx`).
  - `src/components/admin/`: Admin analytics primitives (`AnalyticsPrimitives.tsx`, `AdminFeedbackImage.tsx`).
  - `src/components/i18n/`, `src/components/motion/`, `src/components/blog/`, `src/components/brand/`, `src/components/share/`, `src/components/analytics/`, `src/components/legal/`, `src/components/ui/`.
- Key files: `src/components/studio/GenerationBoard.tsx`, `src/components/studio/ThemeBoard.tsx`, `src/components/studio/RosterPageClient.tsx`, `src/components/billing/CreditPurchaseDialog.tsx`.

**`src/lib/`:**
- Purpose: Core backend services, database query modules, AI provider integrations, storage, billing, i18n, and MCP/Agent tooling.
- Contains:
  - Query/Service modules (`*-queries.ts`): `src/lib/roster-queries.ts`, `src/lib/generate-queries.ts`, `src/lib/refine-queries.ts`, `src/lib/upscale-queries.ts`, `src/lib/album-queries.ts`, `src/lib/billing-queries.ts`, `src/lib/gift-queries.ts`, `src/lib/share-queries.ts`, `src/lib/admin-queries.ts`, `src/lib/retention-queries.ts`.
  - AI & Prompting: `src/lib/prompts.ts`, `src/lib/themes.ts`, `src/lib/theme-catalog.ts`, `src/lib/theme-variations.ts`, `src/lib/vibe-reference.ts`, `src/lib/vibe-selection-plan.ts`, `src/lib/card-art-styles.ts`, `src/lib/replicate/*`, `src/lib/openai/*`, `src/lib/providers/*`.
  - Infrastructure: `src/lib/db.ts`, `src/lib/storage.ts`, `src/lib/auth.ts`, `src/lib/auth-helpers.ts`, `src/lib/auth-client.ts`, `src/lib/stripe.ts`, `src/lib/request-limits.ts`, `src/lib/runtime-flags.ts`, `src/lib/watermark.ts`, `src/lib/revalidate.ts`.
  - Agent & MCP: `src/lib/mcp-server.ts`, `src/lib/mcp-oauth.ts`, `src/lib/agent-access.ts`, `src/lib/agent-reports.ts`.
  - i18n & Content: `src/lib/i18n/{locales.ts,seo.ts,server.ts}`, `src/lib/blog.ts`, `src/lib/rolino-blog.ts`.
- Key files: `src/lib/db.ts`, `src/lib/generate-queries.ts`, `src/lib/storage.ts`, `src/lib/replicate/models.ts`, `src/lib/openai/jobs.ts`.

**`src/data/`:**
- Purpose: Static TypeScript content registries powering SEO landing pages, prompt examples, and theme display metadata.
- Contains: `vibes.ts`, `cards.ts`, `styles.ts`, `occasion-pages.ts`, `birthday-card-pages.ts`, `birthday-card-seo-pages.ts`, `holiday-landing.ts`, `seo-content.ts`, `family-photo-prompts.ts`, `style-prompt-examples.ts`, `theme-display-names.ts`.
- Key files: `src/data/vibes.ts`, `src/data/cards.ts`, `src/data/styles.ts`, `src/data/occasion-pages.ts`.

**`db/`:**
- Purpose: PostgreSQL schema definitions and versioned SQL migrations for the `familyphotoai` schema.
- Contains: `db/schema.ts`, `db/auth-schema.ts`, and `db/migrations/0000_init.sql` through `db/migrations/0020_remote_mcp.sql`.
- Key files: `db/schema.ts`, `db/auth-schema.ts`.

**`tests/`:**
- Purpose: Automated unit and PGlite-backed integration tests executed via `npm test` (`node --import tsx --test tests/*.test.ts`).
- Contains: 40+ `*.test.ts` files covering generation security/hardening/recovery, OpenAI jobs, prompts, billing/checkout, remote MCP, CLI, i18n translations, and SEO routes.
- Key files: `tests/generation-hardening.test.ts`, `tests/generation-recovery-db.test.ts`, `tests/openai-jobs.test.ts`, `tests/remote-mcp.test.ts`.

**`cli/`:**
- Purpose: Zero-dependency Node.js CLI package (`familyshoot`) for read-only aggregate product analytics.
- Contains: `cli/familyshoot.mjs`, `cli/package.json`, `cli/README.md`.

**`scripts/`:**
- Purpose: Standalone Node.js operational scripts for database migrations, Stripe subscription setup, Vercel env sync, R2 orphan detection, and sample image generation.
- Contains: `scripts/check-node-version.mjs`, `scripts/setup-stripe-subscriptions.mjs`, `scripts/find-orphaned-generation-images.mjs`, `scripts/recover-stale-generation-launches.mjs`, `scripts/smoke-test.mjs`, etc.

**`content/` & `src/messages/`:**
- Purpose: Editorial Markdown blog posts (`content/blog/*.md`), SEO cluster JSON (`content/seo/*.json`), and `next-intl` locale dictionaries (`src/messages/{en,de,es,ru,uk}.json`).

## Key File Locations

**Entry Points:**
- `src/proxy.ts`: Edge request proxy for host routing and locale header injection.
- `src/app/layout.tsx`: Root HTML layout, fonts (`Inter`, `Fraunces`), `NextIntlClientProvider`, JSON-LD, analytics.
- `src/app/page.tsx`: Main localized marketing landing page.
- `src/app/studio/layout.tsx`: Authenticated/guest Studio chrome with credit badge and navigation stepper.
- `src/app/api/auth/[...all]/route.ts`: Better Auth catch-all handler.
- `src/app/api/mcp/route.ts`: Remote MCP Streamable HTTP endpoint.
- `cli/familyshoot.mjs`: Standalone CLI entry point.

**Configuration:**
- `next.config.ts`: Next.js configuration, `next-intl` plugin, security headers, redirects.
- `tsconfig.json`: TypeScript strict compiler options and `@/*` / `@/db/*` path aliases.
- `drizzle.config.ts` / `drizzle.auth.config.ts`: Drizzle Kit PostgreSQL migration configs.
- `vercel.json`: Production Vercel Cron job definitions.
- `eslint.config.mjs`, `.prettierrc.json`, `postcss.config.mjs`: Linting, formatting, and Tailwind CSS v4 PostCSS setup.

**Core Logic:**
- `db/schema.ts`: Complete Drizzle PostgreSQL schema for `familyphotoai`.
- `src/lib/db.ts`: Lazy Postgres + Drizzle client proxy.
- `src/lib/generate-queries.ts`: End-to-end shoot creation, credit/preview gating, and status reconciliation.
- `src/lib/replicate/generate.ts` & `src/lib/replicate/models.ts`: Replicate model catalog and prediction fan-out/polling.
- `src/lib/openai/jobs.ts` & `src/lib/openai/images.ts`: Direct OpenAI image job queue and execution.
- `src/lib/storage.ts`: Cloudflare R2 S3 client and `sharp` image normalization.
- `src/lib/billing-queries.ts` & `src/app/api/stripe/webhook/route.ts`: Credit ledger and Stripe webhook fulfillment.
- `src/lib/themes.ts` & `src/lib/prompts.ts`: Photoshoot/card vibe registry and prompt builder.

**Testing:**
- `tests/*.test.ts`: All automated tests (run via `npm test`).

## Naming Conventions

**Files:**
- React components: `PascalCase.tsx` (e.g., `src/components/studio/GenerationBoard.tsx`, `src/app/admin/CreditGrantForm.tsx`).
- Library & domain modules: `kebab-case.ts` (e.g., `src/lib/generate-queries.ts`, `src/lib/vibe-selection-plan.ts`).
- Database query/service modules: `*-queries.ts` under `src/lib/` (e.g., `roster-queries.ts`, `billing-queries.ts`, `album-queries.ts`).
- Next.js App Router conventions: `page.tsx`, `layout.tsx`, `route.ts`, `not-found.tsx`, `robots.ts`, `sitemap.ts`, `manifest.ts`; route-local private components in `_components/` (e.g., `src/app/[slug]/_components/LandingShell.tsx`, `src/app/cards-landing/_components/Hero.tsx`).
- SQL migrations: Zero-padded sequential prefixes `NNNN_snake_case.sql` in `db/migrations/`.
- Operational scripts: `kebab-case.mjs` in `scripts/`.
- Test files: `kebab-case.test.ts` in `tests/`.

**Directories:**
- Route segments and domain folders: `kebab-case` (e.g., `src/app/birthday-cards/`, `src/app/api/upload-location/`, `src/components/studio/`).
- Dynamic route segments: `[param]` or `[...all]` (e.g., `[slug]`, `[id]`, `[imageId]`, `[token]`, `[code]`, `[report]`).

## Where to Add New Code

**New Studio Feature:**
- Route/Page: `src/app/studio/<feature>/page.tsx`
- Interactive UI: `src/components/studio/<FeatureName>.tsx`
- API Mutation/Read endpoints: `src/app/api/<feature>/route.ts`
- Business logic & DB queries: `src/lib/<feature>-queries.ts`
- Tests: `tests/<feature>.test.ts`

**New Photoshoot Vibe / Card / Style:**
- Prompt & theme config: `src/lib/themes.ts` (plus variation prompts in `src/lib/theme-variations.ts` and ordering in `src/lib/theme-catalog.ts`)
- SEO & landing metadata: `src/data/vibes.ts`, `src/data/cards.ts`, or `src/data/styles.ts` (and display name in `src/data/theme-display-names.ts`)
- Sample preview images: `public/themes/` or `public/ai-landing/`
- Translations (if UI copy added): `src/messages/{en,de,es,ru,uk}.json`

**New AI Model or Provider:**
- Model registry entry: `src/lib/replicate/models.ts`
- Replicate-specific parameters: `src/lib/replicate/generate.ts`
- Direct OpenAI parameters/jobs: `src/lib/openai/images.ts` & `src/lib/openai/jobs.ts`
- Admin picker UI: `src/app/admin/DefaultModelPicker.tsx`

**New Database Table or Column:**
- Schema definition: `db/schema.ts` (or `db/auth-schema.ts` for Better Auth tables)
- Migration SQL: `db/migrations/NNNN_<description>.sql` (generated via `npm run db:generate` or authored alongside `drizzle.config.ts`)

**New Read-Only Agent / MCP Report:**
- Report builder: `src/lib/agent-reports.ts`
- MCP tool registration: `src/lib/mcp-server.ts` (`MCP_TOOLS`)
- CLI subcommand: `cli/familyshoot.mjs`
- Tests: `tests/remote-mcp.test.ts` and `tests/agent-api.test.ts`

**Shared Utilities:**
- Pure helpers and cross-cutting modules: `src/lib/<utility-name>.ts` (import via `@/lib/<utility-name>`).

## Special Directories

**`.next/`:**
- Purpose: Next.js build and dev compilation cache.
- Generated: Yes (`next dev` / `next build`).
- Committed: No (gitignored).

**`.planning/`:**
- Purpose: GSD planning and codebase analysis documentation (`.planning/codebase/*.md`).
- Generated: Yes (by GSD agents).
- Committed: Managed by orchestrator/workflow.

**`public/`:**
- Purpose: Static assets served directly at `/` (hero triptychs, theme previews, blog images, icons, OG graphics).
- Generated: Partially (sample images can be regenerated via `scripts/generate-samples.mjs` and `scripts/generate-og-image.mjs`).
- Committed: Yes.

**`output/`:**
- Purpose: Prompt/generation scratch artifacts (e.g., `output/imagegen/hero-preview-prompt.md`).
- Generated: Partially.
- Committed: Yes.

---

*Structure analysis: 2026-12-10*
