# FamilyShoot — Identity & Likeness Quality Fix

## What This Is

FamilyShoot is a Next.js AI family photoshoot and greeting card web application where users upload reference photos of family members, pick a theme/vibe, and generate sets of 4 studio-quality portraits using Replicate and OpenAI image models. Right now, ~60% of generated shoots receive a thumbs down because the generated people do not resemble the people in the input photos — especially in multi-person shoots (3+ people) where faces blend together or lose likeness, even though the settings and lighting look good. This project diagnoses the root causes in the reference-handling, cropping, and prompt-engineering pipeline and ships targeted fixes strictly within the existing configured models.

## Core Value

Every family member in a generated photo — especially in 3+ person group shoots — must clearly resemble their uploaded input photos without blending faces together.

## Business Context

- **Customer**: Consumers and families buying AI family photoshoots and holiday/occasion cards on `familyshoot.com` / `familyshoot.ai`
- **Revenue model**: Credit packs, Pro subscriptions, and gift codes via Stripe Checkout (plus one-time watermarked free preview)
- **Success metric**: Substantially reduce the 60% thumbs-down rate on generations by eliminating multi-person identity drift and face blending

## Requirements

### Validated

- ✓ Multi-step Studio workflow (Roster → Output/Theme → Generation Board → Refine → Album/Export) — existing
- ✓ Presigned direct-to-R2 reference photo uploads with `sharp` validation, EXIF stripping, and resizing — existing
- ✓ Face-crop dialog (`FaceCropDialog`) and multi-photo per-person roster management — existing
- ✓ Dual-provider 4-slot async generation pipeline supporting Replicate (Flux, Nano Banana 2/3/Pro, GPT Image) and direct OpenAI image jobs — existing
- ✓ Theme, vibe, and card prompt catalog (`src/lib/prompts.ts`, `src/lib/themes.ts`, `src/lib/theme-variations.ts`) — existing
- ✓ Refinement, upscaling, credit ledger accounting, free preview watermarking, and admin model/method settings — existing

### Active

- [ ] Audit the end-to-end reference preparation and image-input pipeline (upload normalization, face cropping, reference sheet/collage composition vs multi-image dispatch, ordering/labeling, resolution/aspect handling) across both Replicate and OpenAI paths to identify every cause of multi-person identity drift and face blending
- [ ] Audit prompt construction (`src/lib/prompts.ts`, `src/lib/themes.ts`, `src/lib/theme-variations.ts`, `src/lib/replicate/generate.ts`, `src/lib/openai/*`) for subject-to-reference binding, identity-preservation instructions, conflicting theme/styling language, and 3+ person disambiguation
- [ ] Ship targeted reference-handling and cropping fixes so each family member's facial identity is cleanly isolated, high-resolution, and unambiguously mapped to the model's inputs
- [ ] Ship targeted prompt-engineering fixes that strengthen per-person likeness binding and prevent cross-subject face blending in 3+ person shoots while preserving setting quality
- [ ] Cover all reference-handling and prompt-generation changes with automated unit/regression tests so multi-person reference assembly and prompt invariants cannot silently regress

### Out of Scope

- Adding new external AI models, third-party face-swap APIs, or LoRA training pipelines — strictly constrained to the models already configured in the repo
- Building an internal admin A/B comparison UI — user will validate likeness improvements via manual test shoots in staging/production
- Building an automated visual benchmark harness requiring production customer photos — no production DB or customer photo dataset is available in this environment
- Unrelated codebase tech debt (Stripe webhooks, cleanup cron, ZIP export collisions, DB indexes) — stay laser-focused on generation likeness quality

## Context

- **Observed Production Failure**: ~60% thumbs-down rate on generated family photos. Settings, backgrounds, and lighting are acceptable; the primary failure is that generated faces do not resemble the uploaded people, most severely in 3+ person shoots where faces blend together or drift.
- **Evidence Constraint**: Development and diagnosis in this milestone are code-only (no live production database or real customer photos available). Fixes must be grounded in thorough static analysis of the actual reference-assembly, cropping, provider-payload, and prompt-construction code, plus unit tests verifying exact outputs sent to Replicate/OpenAI. User will run manual test shoots in staging/prod to validate visual likeness.
- **Technical Environment**: Next.js 16.5 App Router monolith, TypeScript, `sharp` for server-side image processing, Cloudflare R2 storage, Replicate SDK + direct OpenAI image API, Node.js 24 built-in test runner (`node --import tsx --test`).
- **Codebase Map**: Existing architecture, stack, conventions, testing, integrations, and concerns are documented in `.planning/codebase/`.

## Constraints

- **Models & Providers**: Stick strictly to current configured models (Replicate / OpenAI) — fix reference handling, cropping, and prompt engineering only
- **Dual-Path Parity**: Both Replicate (`src/lib/replicate/generate.ts`) and direct OpenAI (`src/lib/openai/*`) paths must stay consistent and unbroken
- **Validation Mode**: Code-only verification during implementation; manual staging/prod test shoots by the user for final visual likeness sign-off
- **Credit & UX Safety**: Preserve existing credit-ledger semantics, free-preview flow, and Studio UI contracts without breaking active users

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Constrain fixes strictly to current models (reference handling, cropping, prompts) | Avoid new vendor spend, latency spikes, or migration risk while addressing root causes in the current pipeline | — Pending |
| Prioritize multi-person (3+) likeness and anti-blending | User confirmed 3+ person shoots are the primary source of the 60% thumbs-down rate | — Pending |
| Ship pipeline fixes directly for manual staging/prod testing (no admin A/B UI) | Fastest path to real visual validation without spending scope on internal tooling | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-10 after initialization*
