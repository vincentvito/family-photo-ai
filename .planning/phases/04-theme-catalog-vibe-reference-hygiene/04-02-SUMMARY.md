---
phase: 04-theme-catalog-vibe-reference-hygiene
plan: 02
subsystem: generation-pipeline
tags: [vibe-reference, identity-lock, prompt-engineering, parity, cat-03]
requires:
  - phase: 03-multi-person-framing-model-quality-pipeline-parity
    provides: Unified model quality defaults (2K/2k/high, zero input_fidelity) and Replicate/OpenAI/refine pipeline parity
provides:
  - Selfie-first `imageKeys` ordering (`[...selfieKeys, demo.key]`) in `buildReferenceOutputInputs()`
  - Front-loaded Identity Lock + quarantined style-demo prompt + 4 distinct face-safe slot directions in `buildReferencePrompt()`
  - Order-safe `getReferenceDemoKey()` shared by `validateReferenceInputs()` and `preserveReferenceSelfies()` for both selfie-first and legacy demo-first persisted rows
  - Comprehensive CAT-03 regression test suite in `tests/vibe-reference-generation.test.ts`
affects: [vibe-reference, generate-queries, replicate-generate, refine-queries]
tech-stack:
  added: []
  patterns:
    - "Selfie-first multi-image ordering (`images 1..N` subjects, `image N+1` quarantined style demo)"
    - "Order-agnostic demo key resolution via manifest lookup + `generation-demos/` prefix fallback"
key-files:
  created: []
  modified:
    - src/lib/vibe-reference.ts
    - src/lib/generate-queries.ts
    - tests/vibe-reference-generation.test.ts
decisions:
  - "Resolved demo keys via exported `getReferenceDemoKey()` (manifest match -> `generation-demos/` prefix -> final element fallback) so legacy `[demo, ...selfies]` DB rows remain 100% compatible with retries, refinements, reachability checks, and selfie snapshotting."
  - "Sanitized `subject.name`, `subject.notes`, and `wardrobeNote` through `sanitizePromptUserText()` in `buildReferencePrompt()` to mitigate prompt-delimiter injection (T-04-03)."
  - "Imported `preserveReferenceSelfies` dynamically inside the test after setting temporary `BETTER_AUTH_URL`/`BETTER_AUTH_SECRET` env vars, matching `tests/pipeline-parity-refine.test.ts`, because `generate-queries.ts` transitively loads `auth.ts`."
metrics:
  tasks: 3
  completed_date: "2026-12-10"
status: complete
actuals:
  tasks: 3
  commits: 0
---

# Phase 4 Plan 02: `vibe-reference` De-Contamination & 4-Slot Diversity Summary

**Selfie-first `vibe-reference` image ordering (`images 1..N` subjects, `image N+1` quarantined style demo), 4 distinct face-safe per-slot compositions, and legacy-safe demo-key resolution across validation and selfie snapshotting.**

## What Was Built

1. **Selfie-first ordering, quarantined style demo, and 4-slot diversity (`src/lib/vibe-reference.ts`)**
   - Updated `buildReferenceOutputInputs()` to place subject selfies first (`[...selfieKeys, demo.key]`) and pass `outputIndex` (0..3) into `buildReferencePrompt()` while preserving `version: 1` `ReferenceOutputInput` and Phase 3 `providerSettings` (`2K`/`2k`/`quality: "high"`, zero `input_fidelity`).
   - Rebuilt `buildReferencePrompt()` to front-load a named `Identity Lock` mapped to `image 1` / `images 1–N`, sanitize `subject.name`, `subject.notes`, and `wardrobeNote` via `sanitizePromptUserText()`, add left-to-right spatial anchoring and anti-blending for 3+ subjects, add staggered two-row portrait formation guidance for 4+ subjects at `2:3`, and explicitly quarantine `image N+1` as a style/lighting/color/setting reference ONLY (ignoring all faces, identities, hair, skin tones, and headcount in the demo).
   - Added 4 distinct face-safe per-slot composition directions (`outputIndex % 4`) so single-theme `vibe-reference` shoots emit 4 distinct prompts rather than 4 duplicates.
   - Added and exported `getReferenceDemoKey()` and wired `validateReferenceInputs()` to use it instead of assuming `imageKeys[0]`.

2. **Order-safe selfie snapshotting (`src/lib/generate-queries.ts`)**
   - Exported `preserveReferenceSelfies()` and updated it to identify demo keys via `getReferenceDemoKey()`, copy only unique subject selfie keys into `generations/<id>/references/subject-<n><ext>`, and map each input's `imageKeys` in-place so demo keys remain untouched in their exact position for both new selfie-first (`[...selfies, demo]`) and legacy demo-first (`[demo, ...selfies]`) inputs.

3. **Regression & parity test coverage (`tests/vibe-reference-generation.test.ts`)**
   - Updated existing prompt, ordering, and Replicate retry assertions for selfie-first layout and `image N+1` style quarantine.
   - Added tests covering prompt-injection sanitization of subject `name`/`notes`, 4 distinct slot prompts on single-theme 4-subject `2:3` shoots with spatial anchoring + anti-blending + two-row guidance, and order-safe `getReferenceDemoKey()` + `preserveReferenceSelfies()` across both new and legacy layouts.

## Verification Results

- **Tracer check (Task 1):** `TRACER_OK 4` — confirmed selfie-first `imageKeys[0]`, demo in final slot, and 4 distinct prompts for single-theme shoot.
- **Automated test suites (27/27 passed, 0 failed):**
  - `tests/vibe-reference-generation.test.ts` (9/9 passed)
  - `tests/generation-launch.test.ts` (2/2 passed)
  - `tests/pipeline-parity-refine.test.ts` (8/8 passed)
  - `tests/multiperson-framing-quality.test.ts` (3/3 passed)
  - `tests/openai-images.test.ts` (5/5 passed)
- **TypeScript (`npx tsc --noEmit`):** Passed with 0 errors.
- **ESLint (`npx eslint src/lib/vibe-reference.ts src/lib/generate-queries.ts tests/vibe-reference-generation.test.ts`):** Passed with 0 errors/warnings.
- **Prettier (`npx prettier --check src/lib/vibe-reference.ts src/lib/generate-queries.ts tests/vibe-reference-generation.test.ts`):** Passed (`All matched files use Prettier code style!`).

## Deviations from Plan

- **[Rule 3 - Blocking] Dynamic import of `generate-queries.ts` in test:** Importing `preserveReferenceSelfies` statically at the top of `tests/vibe-reference-generation.test.ts` triggered `src/lib/auth.ts`'s eager `BETTER_AUTH_URL or NEXT_PUBLIC_APP_URL is required` guard in test environments without `.env.local`. Switched to a scoped dynamic `await import("../src/lib/generate-queries")` inside the test after setting temporary `BETTER_AUTH_URL` / `BETTER_AUTH_SECRET` values (restored via `t.after()`), matching the existing pattern in `tests/pipeline-parity-refine.test.ts`.
- **Git commits:** Per execution environment note, `git user.name` / `git user.email` are unset, so no git commits were created; all modified files are cleanly verified on disk.

## Self-Check: PASSED

- Verified files exist on disk: `src/lib/vibe-reference.ts`, `src/lib/generate-queries.ts`, `tests/vibe-reference-generation.test.ts`.
- Verified zero edits to `04-01-PLAN.md` files (`src/lib/themes.ts`, `src/lib/theme-variations.ts`, `src/lib/prompts.ts`, `tests/theme-catalog-hygiene.test.ts`).
- Verified all 27 tests, `tsc --noEmit`, `eslint`, and `prettier --check` exit 0.
