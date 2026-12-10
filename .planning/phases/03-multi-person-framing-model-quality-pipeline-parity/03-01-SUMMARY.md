---
phase: 03-multi-person-framing-model-quality-pipeline-parity
plan: 01
subsystem: generation-pipeline
tags: [framing, multi-person, replicate, openai, quality, resolution]
requires:
  - phase: 02-identity-first-prompt-architecture
    provides: Front-loaded identity-lock prompts and deduplicated camera/framing lines
provides:
  - Subject-count-aware multi-person framing in buildVariantPrompt() and buildGenerationPredictionPrompts()
  - Staggered two-row portrait composition guidance for 4+ subjects at 2:3
  - Backward-compatible OpenAIImageInput (version: 1) supporting low/medium/high quality without input_fidelity
  - Global High quality and 2K/2k resolution defaults across MODEL_CATALOG, Replicate dispatch, and vibe-reference payloads
affects:
  - src/lib/replicate/generate.ts
  - src/lib/openai/image-input.ts
  - src/lib/replicate/models.ts
  - src/lib/vibe-reference.ts
tech-stack:
  added: []
  patterns:
    - Subject-count-aware composition tuning via tuneCompositionModeForSubjectCount()
    - Backward-compatible schema widening on version: 1 persisted job inputs
key-files:
  created:
    - tests/multiperson-framing-quality.test.ts
  modified:
    - src/lib/replicate/generate.ts
    - src/lib/openai/image-input.ts
    - src/lib/replicate/models.ts
    - src/lib/vibe-reference.ts
    - tests/openai-images.test.ts
    - tests/vibe-reference-generation.test.ts
    - tests/generation-prediction-prompts.test.ts
    - tests/admin-model-picker.test.ts
    - tests/admin-openai-picker.test.ts
key-decisions:
  - Keep version: z.literal(1) on OpenAIImageInput and widen quality to z.enum(["low", "medium", "high"]) so existing persisted medium jobs remain parseable while new requests default to high
  - Preserve all 10 existing GenerationModelId keys verbatim in MODEL_CATALOG while upgrading tierLabel/gptImageQuality to High quality and 2K resolution
  - Honor saved providerSettings.resolution on retries in createSinglePrediction() so legacy 1K/1k retries stay deterministic while new dispatches default to 2K/2k
patterns-established:
  - 3+ subject variant prompts upgrade distant environmental crops (35-55%, moderate-wide) to moderate-close 60-75% group crops, enforce unobstructed front/three-quarter faces, and swap walking motion blur for crisp sharp faces
  - 4+ subject 2:3 portrait prompts emit an explicit "Portrait 2:3 group arrangement:" two-row staggered layout rule
requirements-completed: [PIPE-01, PIPE-02, PIPE-03, PIPE-04]
metrics:
  duration: 3m 23s
  completed: 2026-12-10
status: complete
actuals:
  tasks: 3
  commits: 0
  plan_head_before: 2a9357d252550e3db642c78ebf62180f02d1066f
  plan_head_after: 2a9357d252550e3db642c78ebf62180f02d1066f
---

# Phase 3 Plan 01: Multi-Person Framing & Global Model Quality Summary

**Subject-count-aware face-first framing for 3+/4+ person shoots (including 2:3 staggered two-row portrait composition) and global `High quality` / `2K` / `2k` defaults across OpenAI, Nano Banana, and FLUX 3 without `input_fidelity`.**

## Performance

- **Duration:** 3m 23s (`2026-12-10T11:10:40Z` – `2026-12-10T11:14:03Z`)
- **Tasks:** 3 / 3 completed
- **Files created:** 1 (`tests/multiperson-framing-quality.test.ts`, 333 lines)
- **Files modified:** 9

## Accomplishments

1. **Task 1 — End-to-end 3+/4+ subject-aware variant framing & Replicate 2K/2k/high dispatch (`src/lib/replicate/generate.ts`)**
   - Threaded `subjects?: Subject[]` through `createSinglePrediction()`, `createGenerationPredictions()`, `buildGenerationPredictionPrompts()`, and `buildVariantPrompt()` (renaming `_aspectRatio` to `aspectRatio`).
   - Added `tuneCompositionModeForSubjectCount(mode, subjectCount, aspectRatio)` invoked after `tuneCompositionMode()` when `subjectCount >= 3`:
     - Upgrades `facePriority` from `"medium"` to `"high"` for 3 subjects and to `"critical"` for 4+ subjects.
     - Eliminates `35-50%`, `40-55%`, and `35-55%` distant environmental / `moderate-wide` crops, upgrading to `"medium-close group card crop"` or `"medium group portrait crop"` at `moderate-close` distance with `60-75%` height, `environmentPriority: "medium"`, and `backgroundComplexity: "moderate"`.
   - Updated `buildCompositionModePrompt()` and `renderPoseLogic()` so 3+ subject prompts require unobstructed front or three-quarter faces and `"crisp sharp faces"` instead of `"restrained motion blur"`, and 4+ subject `2:3` portrait prompts emit an explicit `"Portrait 2:3 group arrangement:"` two-row staggered layout directive.
   - Updated `createSinglePrediction()` defaults to `"2k"` for `flux-3-image`, `"2K"` for `nanobanana` / `nano-banana-3` / `nano-banana-pro` (preserving `providerSettings.resolution` on retries), and `quality: args.providerSettings?.quality ?? model.gptImageQuality ?? "high"` for Replicate OpenAI models without ever sending `input_fidelity`.

2. **Task 2 — Backward-compatible `OpenAIImageInput`, `MODEL_CATALOG`, and `vibe-reference` defaults**
   - `src/lib/openai/image-input.ts`: Widened `quality` from `z.literal("medium")` to `z.enum(["low", "medium", "high"])` on `version: z.literal(1)` without adding `input_fidelity`.
   - `src/lib/replicate/models.ts`: Preserved all 10 `GenerationModelId` keys while updating `nano-banana-3`, `flux-3-image`, and `nanobanana` to `2K resolution` (`· 2K` labels) and `openai-sunburst-medium`, `openai-flare-medium`, and `gpt-image-2` to `High quality` / `gptImageQuality: "high"`.
   - `src/lib/vibe-reference.ts`: Widened `ReferenceOutputInput["providerSettings"]["resolution"]` to `"1K" | "2K" | "1k" | "2k"` and updated `buildReferenceOutputInputs()` to emit `"2k"` for `flux-3-image`, `"2K"` for `nanobanana` / `nano-banana-3` / `nano-banana-pro`, and `quality: MODEL_CATALOG[args.modelId].gptImageQuality ?? "high"` for OpenAI models.

3. **Task 3 — Updated existing provider/admin tests & expanded regression suite**
   - Updated `tests/openai-images.test.ts` to verify both `quality: "high"` and backward-compatible `quality: "medium"` on `version: 1` with `form.has("input_fidelity") === false` and rejection of unknown quality strings.
   - Updated `tests/vibe-reference-generation.test.ts`, `tests/admin-model-picker.test.ts`, `tests/admin-openai-picker.test.ts`, and `tests/generation-prediction-prompts.test.ts` for `2K`/`2k`/`High quality` and 3+ subject framing.
   - Created comprehensive `tests/multiperson-framing-quality.test.ts` covering 1–2 subject preservation, 3-person face-first framing, 4+ subject `2:3` vs `3:2` staggered row behavior, `OpenAIImageInput` backward compatibility, all 10 `GENERATION_MODEL_IDS`, legacy retry resolution preservation, and absence of `input_fidelity`.

## Verification Results

All automated checks passed with exit code `0`:
- **Tests (10 suites, 35 tests):** `node --import tsx --test tests/multiperson-framing-quality.test.ts tests/openai-images.test.ts tests/openai-jobs.test.ts tests/vibe-reference-generation.test.ts tests/generation-prediction-prompts.test.ts tests/admin-model-picker.test.ts tests/admin-openai-picker.test.ts tests/sunburst-generation.test.ts tests/flare-generation.test.ts tests/identity-first-prompts.test.ts` — **35 pass, 0 fail, 0 skipped**.
- **TypeScript:** `npx tsc --noEmit` — **0 errors**.
- **ESLint:** `npx eslint` on all 10 modified/created files — **0 errors, 0 warnings**.
- **Prettier:** `npx prettier --check` on all 10 modified/created files — **all matched files use Prettier code style**.

## Deviations from Plan

- **Git commits skipped (environment constraint):** Git `user.name` and `user.email` are unset in this environment; per execution instructions, no git identity was fabricated and changes are left cleanly verified in the working tree (`commits: 0`).

## Self-Check: PASSED

- All 10 created/modified files verified on disk.
- Zero stubs or TODOs introduced.
- All 35 tests, `tsc --noEmit`, `eslint`, and `prettier --check` passed cleanly.
