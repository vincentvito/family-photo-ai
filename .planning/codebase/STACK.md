---
last_mapped_commit: 2a9357d252550e3db642c78ebf62180f02d1066f
last_mapped_at: 2026-12-10
---
# Technology Stack

**Analysis Date:** 2026-12-10

## Languages

**Primary:**
- TypeScript 5.9.3 - Application code, API routes, database schema, shared libraries, and tests (`src/`, `db/`, `tests/`)

**Secondary:**
- JavaScript (ESM `.mjs`) - Node runtime scripts, CLI utility, and build configs (`scripts/`, `cli/familyshoot.mjs`, `eslint.config.mjs`, `postcss.config.mjs`)
- SQL (PostgreSQL) - Hand-authored and Drizzle-managed schema migrations (`db/migrations/*.sql`)
- CSS - Tailwind CSS v4 styles and landing page styles (`src/app/globals.css`, `src/app/cards-landing/landing-cards.css`)

## Runtime

**Environment:**
- Node.js `>=24.22.1 <25` (pinned to `24.22.1` in `.nvmrc` and enforced at `predev`, `prebuild`, and `prestart` via `scripts/check-node-version.mjs`)
- Next.js Node.js runtime (`export const runtime = "nodejs"`) for server routes that use `sharp`, Postgres, Stripe, R2, and MCP

**Package Manager:**
- npm (engines enforced via `package.json`)
- Lockfile: `package-lock.json` present

## Frameworks

**Core:**
- Next.js `16.5.0` (App Router) - Full-stack web framework, SSR/RSC, Route Handlers, `next/font/google`, `next/script`, and `src/proxy.ts` request proxy
- React `19.3.1` & React DOM `19.3.1` - UI rendering
- Tailwind CSS `^4.3.5` with `@tailwindcss/postcss` `^4.3.5` - Utility-first styling (`postcss.config.mjs`)
- `next-intl` `^4.16.3` - Internationalization across 5 locales (`en`, `de`, `uk`, `ru`, `es`) configured via `next.config.ts`, `src/i18n/request.ts`, `src/lib/i18n/locales.ts`, and `src/messages/*.json`

**Testing:**
- Node.js built-in test runner (`node --import tsx --test tests/*.test.ts`)
- `@testing-library/react` `^16.3.3` + `jsdom` `^30.1.3` - Component and DOM testing
- `@electric-sql/pglite` `^0.5.17` - Embedded PostgreSQL for database integration tests without an external Postgres instance

**Build/Dev:**
- `tsx` `^4.23.15` - TypeScript execution for tests and scripts
- ESLint `^9.39.5` with `eslint-config-next` `16.5.0` (`core-web-vitals` + `typescript` presets in `eslint.config.mjs`)
- Prettier `^3.10.2` (`.prettierrc.json`, `.prettierignore`)
- `drizzle-kit` `^0.31.11` - Schema push, migration generation, and Drizzle Studio (`drizzle.config.ts`, `drizzle.auth.config.ts`)

## Key Dependencies

**Critical:**
- `drizzle-orm` `^0.45.4` + `postgres` `^3.4.10` (`postgres.js`) - PostgreSQL ORM and connection pooling (`src/lib/db.ts`, `db/schema.ts`, `db/auth-schema.ts`)
- `better-auth` `^1.7.29` - Authentication framework with Drizzle PG adapter, `emailOTP`, `admin`, and Google OAuth (`src/lib/auth.ts`)
- `stripe` `22.4.0` - Checkout sessions, subscriptions, billing portal, and webhook verification (`src/lib/stripe.ts`, `src/app/api/stripe/*`)
- `replicate` `^1.4.0` - AI image generation, refinement, and upscaling client (`src/lib/replicate/client.ts`)
- `@aws-sdk/client-s3` `^3.1185.0` & `@aws-sdk/s3-request-presigner` `^3.1185.0` - S3-compatible object storage and presigned PUT uploads for Cloudflare R2 (`src/lib/storage.ts`)
- `sharp` `0.35.6` - Server-side image validation, EXIF stripping, resizing, watermarking, and format conversion (`serverExternalPackages: ["sharp"]` in `next.config.ts`)
- `@modelcontextprotocol/sdk` `^1.32.2` - Remote MCP server over Streamable HTTP (`src/lib/mcp-server.ts`, `src/app/api/mcp/route.ts`)
- `zod` `^4.6.7` - Runtime schema validation for API inputs, OpenAI image job payloads, and MCP tool schemas

**Infrastructure & UI:**
- `@rolino/nextjs-blog` `0.5.0-beta.0` - Headless blog delivery and cache-tag revalidation (`src/lib/rolino-blog.ts`, `src/app/api/rolino/revalidate/route.ts`)
- `archiver` `^8.0.0` - ZIP archive streaming for album exports (`src/app/api/export/album/route.ts`)
- `disposable-email-domains` `^1.0.62` - Local blocklist preventing temporary emails at signup (`src/lib/signup-email-policy.ts`)
- `framer-motion` `^12.43.0` - UI animations (`src/components/motion/*`)
- `recharts` `^3.11.3` - Admin analytics charts (`src/app/admin/TrendChart.tsx`)
- `nanoid` `5.1.16` - Compact unique IDs for DB records and object keys
- `clsx` `^2.1.1` - Conditional CSS class composition

## Configuration

**Environment:**
- Local environment files present: `.env.example` and `.env.local` (contents not inspected)
- Loaded automatically by Next.js and explicitly via `@next/env` (`loadEnvConfig`) in `drizzle.config.ts` and `drizzle.auth.config.ts`
- Dev mock mode supported via `MOCK_MODE` / `NEXT_PUBLIC_MOCK_MODE` (`src/lib/runtime-flags.ts`, `src/lib/providers/mock.ts`)
- Feature flags and origins: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_OG_IMAGE_URL`, `NEXT_PUBLIC_MERCH_STORE_ENABLED`, `NEXT_PUBLIC_MERCH_STORE_ORIGIN`, `FAMILYSHOOT_MCP_ORIGIN`, `FAMILYSHOOT_MCP_ALLOWED_ORIGINS`

**Build & Tooling Config Files:**
- `next.config.ts` - `next-intl` plugin, `sharp` externalization, `media.getrolino.com` remote image pattern, `/cards-landing` redirect, security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, `X-Robots-Tag` on `/share/*`)
- `tsconfig.json` - Strict TypeScript (`target: ES2022`, `moduleResolution: bundler`, path aliases `@/*` → `./src/*` and `@/db/*` → `./db/*`)
- `drizzle.config.ts` & `drizzle.auth.config.ts` - PostgreSQL dialect scoped to the `familyphotoai` schema; prefers `DIRECT_URL` over `DATABASE_URL`
- `vercel.json` - Vercel Cron schedules (`/api/admin/openai-jobs` every 5 minutes, `/api/admin/cleanup-expired` daily at 07:00 UTC)
- `src/proxy.ts` - Host-based routing (`familyshoot.ai` → `/cards` rewrite / `familyshoot.com` 301 redirect) and locale prefix rewriting
- `cli/package.json` - Separate private ESM package (`familyshoot-cli`, Node `>=24`) exposing `cli/familyshoot.mjs`

## Platform Requirements

**Development:**
- Node.js `24.22.1` (24.x `<25`) enforced by `scripts/check-node-version.mjs`
- Dev server runs on port `3010` (`npm run dev` → `next dev -p 3010`)
- PostgreSQL database (or PGlite for unit/integration tests) and optional mock mode (`NEXT_PUBLIC_MOCK_MODE=1`) for zero-cost local development

**Production:**
- Vercel (Node.js 24.x runtime, serverless functions with `maxDuration` up to `300`s on background/cron routes, `.vercelignore`, `vercel.json` crons)
- Direct browser-to-R2 presigned PUT uploads to stay under Vercel's 4.5 MB serverless request body limit (`src/lib/storage.ts`)
- PostgreSQL with connection pooling (`prepare: false` for PgBouncer/transaction pooler compatibility in `src/lib/db.ts`)

---

*Stack analysis: 2026-12-10*
