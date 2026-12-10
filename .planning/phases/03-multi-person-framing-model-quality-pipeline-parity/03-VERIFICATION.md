---
phase: 03-multi-person-framing-model-quality-pipeline-parity
verified: 2026-12-10T11:24:00Z
status: passed
score: 9/9 must-haves verified
covered_files:
  - .planning/phases/03-multi-person-framing-model-quality-pipeline-parity/03-01-PLAN.md
  - .planning/phases/03-multi-person-framing-model-quality-pipeline-parity/03-01-SUMMARY.md
  - .planning/phases/03-multi-person-framing-model-quality-pipeline-parity/03-02-PLAN.md
  - .planning/phases/03-multi-person-framing-model-quality-pipeline-parity/03-02-SUMMARY.md
  - src/lib/generate-queries.ts
  - src/lib/openai/image-input.ts
  - src/lib/providers/types.ts
  - src/lib/refine-queries.ts
  - src/lib/replicate/generate.ts
  - src/lib/replicate/models.ts
  - src/lib/replicate/refine.ts
  - src/lib/vibe-reference.ts
  - tests/admin-model-picker.test.ts
  - tests/admin-openai-picker.test.ts
  - tests/generation-prediction-prompts.test.ts
  - tests/multiperson-framing-quality.test.ts
  - tests/openai-images.test.ts
  - tests/pipeline-parity-refine.test.ts
  - tests/vibe-reference-generation.test.ts
covered_digest: "v4:sha256:3b3e9e9590f3de588d259de0b79216d258473fa11e127f5fa241207053f8f4e8"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 3: Multi-Person Framing, Model Quality & Pipeline Parity Verification Report

**Phase Goal:** Multi-person (3+) shoots receive face-first framing, global high-quality / 2K model settings, immutable reference snapshots, and full refinement parity across both Replicate and Direct OpenAI paths
**Verified:** 2026-12-10T11:24:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | `buildVariantPrompt()` and `buildGenerationPredictionPrompts()` accept `subjects` so 3+ person shoots enforce `facePriority: "high"/"critical"`, eliminate `35-55%` distant environmental crops, and require unobstructed front or three-quarter faces | ✓ VERIFIED | `src/lib/replicate/generate.ts:284-309, 372-430, 562-598, 796-825, 896-906` (`tuneCompositionModeForSubjectCount`, `buildCompositionModePrompt`, `renderPoseLogic`); tested in `tests/multiperson-framing-quality.test.ts` and `tests/generation-prediction-prompts.test.ts` |
| 2 | 4+ person shoots rendered at `2:3` portrait explicitly receive staggered two-row portrait composition guidance to prevent edge squeezing | ✓ VERIFIED | `src/lib/replicate/generate.ts:577-580, 814-818` emits `"Portrait 2:3 group arrangement: arrange subjects in two staggered rows..."` only when `subjectCount >= 4 && aspectRatio === "2:3"`; verified by `tests/multiperson-framing-quality.test.ts` and `tests/pipeline-parity-refine.test.ts` |
| 3 | `OpenAIImageInput` (`version: 1`) accepts `quality` values `low`, `medium`, and `high` so existing persisted `medium` jobs remain parseable while new Direct OpenAI and Replicate OpenAI requests default to `quality: "high"` and never send `input_fidelity` to `gpt-image-2` or `gpt-image-2.5-*` | ✓ VERIFIED | `src/lib/openai/image-input.ts:5-14` (`version: z.literal(1)`, `quality: z.enum(["low", "medium", "high"])`), `src/lib/openai/images.ts:24-32`, `src/lib/replicate/models.ts:90-171`, `src/lib/replicate/generate.ts:267-275`, `src/lib/generate-queries.ts:452-464`; `grep -rn "input_fidelity" src/` returned 0 matches; verified by `tests/openai-images.test.ts`, `tests/multiperson-framing-quality.test.ts`, and `tests/pipeline-parity-refine.test.ts` |
| 4 | Nano Banana (`nanobanana`, `nano-banana-3`, `nano-banana-pro`) and FLUX 3 (`flux-3-image`) dispatch at `2K` / `2k` globally across `current-prompt` and `vibe-reference` payloads | ✓ VERIFIED | `src/lib/replicate/models.ts:72-89, 134-151`, `src/lib/replicate/generate.ts:240-266`, `src/lib/vibe-reference.ts:129-140`; verified by `tests/multiperson-framing-quality.test.ts`, `tests/vibe-reference-generation.test.ts`, `tests/admin-model-picker.test.ts`, and `tests/admin-openai-picker.test.ts` |
| 5 | 4+ person photoshoots without an explicit `aspectOverride` automatically bias `2:3` themes to `3:2` landscape, while explicit `2:3` overrides remain `2:3` and receive staggered two-row framing | ✓ VERIFIED | `src/lib/generate-queries.ts:273-281` biases `2:3` → `3:2` only when `!parsed.customVibe && !parsed.aspectOverride && outputType === "photoshoot" && orderedRoster.length >= 4 && theme.aspectRatio === "2:3"`; verified on PGlite in `tests/pipeline-parity-refine.test.ts` |
| 6 | Direct OpenAI shoots enqueue `image_jobs` with `quality: "high"`, and `nano-banana-3` allows up to 14 reference images instead of truncating at 10 | ✓ VERIFIED | `src/lib/generate-queries.ts:330, 455, 654-658` (`maxReferenceImagesForModel()` returns `14` for `nanobanana`, `nano-banana-3`, `nano-banana-pro`; `directInputs` sets `quality: MODEL_CATALOG[modelId].gptImageQuality ?? "high"`); verified in `tests/pipeline-parity-refine.test.ts` |
| 7 | Replicate `current-prompt` shoots snapshot subject reference selfies (and `locationReferencePath` when set) to `generations/<id>/references/` and persist the snapshotted paths to `subjectSnapshot` before dispatching predictions | ✓ VERIFIED | `src/lib/generate-queries.ts:525-559, 608-647` (`preserveSubjectReferences` updates `schema.generations.subjectSnapshot` and `locationReferencePath` inside the credit-refund `.catch()` boundary before `createGenerationPredictions()`); verified on PGlite in `tests/pipeline-parity-refine.test.ts` |
| 8 | Subject ordering is unified across `current-prompt` and `vibe-reference` when `subjectIds` is provided, and `Theme.supportsPets` is enforced before `createGenerationRecord()` deducts credits | ✓ VERIFIED | `src/lib/generate-queries.ts:266-271` (`orderedRoster` used everywhere; divergent `referenceRoster` removed), `303-310` (`supportsPets === false` throws before `createGenerationRecord()` at line 472); verified on PGlite in `tests/pipeline-parity-refine.test.ts` |
| 9 | Replicate refinements in `refine-queries.ts` and `replicate/refine.ts` preserve subject reference photos, `generationMethod`, `referenceInputs`, and `slot.basePrompt` | ✓ VERIFIED | `src/lib/refine-queries.ts:79-111, 119-134, 250-318` (`parsePredictionSlots`, `resolveOriginalSlot`, `runRegeneration` for both `vibe-reference` and `current-prompt`), `src/lib/replicate/refine.ts:12-60`, `src/lib/providers/types.ts:44-52`; verified in `tests/pipeline-parity-refine.test.ts` |

**Score:** 9/9 truths verified (0 present, behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/lib/replicate/generate.ts` | Subject-count-aware `buildVariantPrompt()`, `buildGenerationPredictionPrompts()`, `createSinglePrediction()`, and global `2K`/`2k` + `quality: "high"` Replicate dispatch | ✓ VERIFIED | Exists, 944 lines, contains `tuneCompositionModeForSubjectCount`, wired into `generate-queries.ts` and `refine-queries.ts` |
| `src/lib/openai/image-input.ts` | Backward-compatible `version: 1` `OpenAIImageInput` schema supporting `low`, `medium`, and `high` quality without `input_fidelity` | ✓ VERIFIED | Exists, 21 lines, `quality: z.enum(["low", "medium", "high"])`, wired into `images.ts`, `generate-queries.ts`, and `refine-queries.ts` |
| `src/lib/replicate/models.ts` | Global High quality and 2K resolution catalog defaults for OpenAI, Nano Banana, and FLUX 3 models | ✓ VERIFIED | Exists, 186 lines, all 10 `GenerationModelId` keys preserved, wired across providers and admin UI |
| `src/lib/vibe-reference.ts` | `ReferenceOutputInput` `providerSettings` supporting `2K` / `2k` / `high` quality defaults | ✓ VERIFIED | Exists, 189 lines, emits `"2k"` / `"2K"` / `quality: "high"`, wired into `generate-queries.ts`, `replicate/generate.ts`, and `refine-queries.ts` |
| `src/lib/generate-queries.ts` | Unified `orderedRoster`, `supportsPets` pre-credit guard, 4+ `3:2` landscape bias, `nano-banana-3` 14-image cap, Direct OpenAI `quality: "high"`, and `preserveSubjectReferences()` snapshotting | ✓ VERIFIED | Exists, 1399 lines, all orchestration parity invariants present and tested |
| `src/lib/refine-queries.ts` | Full `PredictionSlot` parsing and Replicate refine parity for both `vibe-reference` (`referenceInputs`) and `current-prompt` (`slot.basePrompt`, `exactPrompt`, `subjects`) | ✓ VERIFIED | Exists, 528 lines, `parsePredictionSlots`, `resolveOriginalSlot`, and `runRegeneration` wired and tested |
| `src/lib/replicate/refine.ts` | Legacy Replicate refine helper updated to include subject reference URLs in `input_images` and `quality: "high"` | ✓ VERIFIED | Exists, 60 lines, imports `buildReferenceUrls`, sets `quality: "high"`, maps image 1..N in `buildRefinePrompt` |
| `src/lib/providers/types.ts` | `RefineArgs` extended with optional `subjects` and `locationReferencePath` | ✓ VERIFIED | Exists, 76 lines, additive optional fields preserve compatibility with `MockProvider` |
| `tests/multiperson-framing-quality.test.ts` | Automated verification of 3+/4+ framing rules, 2:3 staggered two-row rule, backward-compatible `OpenAIImageInput`, absence of `input_fidelity`, and `2K`/`2k`/`high` payloads | ✓ VERIFIED | Exists, 333 lines, 5/5 tests pass |
| `tests/pipeline-parity-refine.test.ts` | Offline and PGlite regression tests for `supportsPets`, 4+ `3:2` bias, `nano-banana-3` cap, unified ordering, Replicate selfie snapshotting, Direct OpenAI `quality: "high"`, and Replicate refine parity | ✓ VERIFIED | Exists, 861 lines, 8/8 tests pass |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `src/lib/replicate/generate.ts` | `src/lib/replicate/models.ts` | `import { MODEL_CATALOG, ... } from "./models"` used in `createSinglePrediction()` | ✓ WIRED | Lines 2, 222, 240-275 resolve `model.gptImageQuality ?? "high"`, `"2K"`, and `"2k"` |
| `src/lib/vibe-reference.ts` | `src/lib/replicate/models.ts` | `import { MODEL_CATALOG, ... } from "./replicate/models"` used in `buildReferenceOutputInputs()` | ✓ WIRED | Lines 3, 128-140 emit `2K`/`2k`/`quality: "high"` |
| `src/lib/openai/images.ts` | `src/lib/openai/image-input.ts` | `import { OpenAIImageInput } from "./image-input"` parsed and forwarded to `FormData` | ✓ WIRED | Lines 1, 24-32 set `quality` and never set `input_fidelity` |
| `src/lib/generate-queries.ts` | `src/lib/replicate/generate.ts` | `buildGenerationPredictionPrompts`, `createGenerationPredictions`, `createSinglePrediction` | ✓ WIRED | Lines 30-41, 379, 406, 546, 1000 forward `subjects` through launch, preview, debug, and retry |
| `src/lib/generate-queries.ts` | `src/lib/storage.ts` | `copyStoredImage` inside `preserveSubjectReferences()` | ✓ WIRED | Lines 6, 526-540, 608-647 copy selfies/location ref to `generations/<id>/references/` and persist to DB |
| `src/lib/refine-queries.ts` | `src/lib/replicate/generate.ts` | `buildReferenceUrls`, `createSinglePrediction` in `runRegeneration()` | ✓ WIRED | Lines 10-16, 266-275, 291-316 preserve `slot.basePrompt`, `exactPrompt`, `subjects`, and `referenceInputUrls(saved)` |
| `src/lib/refine-queries.ts` | `src/lib/vibe-reference.ts` | `referenceInputUrls`, `ReferenceInputUnavailableError`, `ReferenceOutputInput` | ✓ WIRED | Lines 26-30, 250-278 validate `saved.version === 1` and dispatch saved `referenceInputs` |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full repository test suite | `npm test` | 229 tests: 227 pass, 0 fail, 2 unrelated pre-existing skips (Windows credential test on macOS, pre-existing stale launch recovery test) | ✓ PASS |
| Phase 3 targeted test suites (7 files) | `node --import tsx --test tests/multiperson-framing-quality.test.ts tests/pipeline-parity-refine.test.ts tests/openai-images.test.ts tests/vibe-reference-generation.test.ts tests/generation-prediction-prompts.test.ts tests/admin-model-picker.test.ts tests/admin-openai-picker.test.ts` | 32 tests: 32 pass, 0 fail, 0 skipped | ✓ PASS |
| TypeScript static typecheck | `npx tsc --noEmit` | Exit code 0, zero diagnostics | ✓ PASS |
| ESLint on all 15 Phase 3 modified/created files | `npx eslint <15 files>` | Exit code 0, 0 errors, 0 warnings | ✓ PASS |
| Prettier check on all 15 Phase 3 modified/created files | `npx prettier --check <15 files>` | Exit code 0, all matched files formatted | ✓ PASS |
| Zero `input_fidelity` in `src/` | `grep -rn "input_fidelity" src/` | 0 matches | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| PIPE-01 | 03-01 | Pass `subjects` into `buildVariantPrompt()` so 3+ person shoots enforce `facePriority: "high"/"critical"`, eliminate `35–55%` distant environmental crops, and keep faces unobstructed front/three-quarter | ✓ SATISFIED | `src/lib/replicate/generate.ts:372-430, 562-598, 796-825, 896-906`; `tests/multiperson-framing-quality.test.ts` |
| PIPE-02 | 03-01, 03-02 | Bias 4+ person shoots toward `3:2` landscape framing (or staggered two-row composition when portrait `2:3` is explicitly requested) to maximize per-face pixel area | ✓ SATISFIED | `src/lib/generate-queries.ts:273-281`, `src/lib/replicate/generate.ts:577-580, 814-818`; `tests/pipeline-parity-refine.test.ts`, `tests/multiperson-framing-quality.test.ts` |
| PIPE-03 | 03-01, 03-02 | Widen `OpenAIImageInput` (`version: 1` backward-compatible) and provider defaults to use `quality: "high"` globally across all Direct OpenAI and Replicate OpenAI shoots (explicitly never sending `input_fidelity` to `gpt-image-2` / `2.5-*`) | ✓ SATISFIED | `src/lib/openai/image-input.ts:5-14`, `src/lib/openai/images.ts:24-32`, `src/lib/replicate/models.ts:90-171`, `src/lib/replicate/generate.ts:267-275`, `src/lib/generate-queries.ts:452-464`; `tests/openai-images.test.ts`, `tests/pipeline-parity-refine.test.ts` |
| PIPE-04 | 03-01, 03-02 | Upgrade Nano Banana (`nanobanana`, `nano-banana-3`, `nano-banana-pro`) and FLUX 3 (`flux-3-image`) to `2K` / `2k` globally across all shoots, and fix `nano-banana-3` max-image cap from `10` to `14` in `src/lib/generate-queries.ts` | ✓ SATISFIED | `src/lib/replicate/models.ts:72-89, 134-151`, `src/lib/replicate/generate.ts:240-266`, `src/lib/vibe-reference.ts:129-140`, `src/lib/generate-queries.ts:330, 654-658`; `tests/multiperson-framing-quality.test.ts`, `tests/pipeline-parity-refine.test.ts`, `tests/vibe-reference-generation.test.ts` |
| PIPE-05 | 03-02 | Snapshot subject reference selfies to `generations/<id>/references/` for Replicate `current-prompt` shoots, unify subject ordering (`effectiveRoster` vs `referenceRoster`), and enforce `Theme.supportsPets` | ✓ SATISFIED | `src/lib/generate-queries.ts:266-271, 303-310, 525-559, 608-647`; `tests/pipeline-parity-refine.test.ts` |
| PIPE-06 | 03-02 | Restore Replicate refine parity in `src/lib/refine-queries.ts` and `src/lib/replicate/refine.ts` so refinements preserve subject reference photos, `generationMethod`, `referenceInputs`, and `slot.basePrompt` | ✓ SATISFIED | `src/lib/refine-queries.ts:79-134, 250-318`, `src/lib/replicate/refine.ts:12-60`, `src/lib/providers/types.ts:44-52`; `tests/pipeline-parity-refine.test.ts` |

### Anti-Patterns Found

None. Zero `TBD`, `FIXME`, `XXX`, `TODO`, `HACK`, or `PLACEHOLDER` markers across all Phase 3 modified and created files, and zero stub implementations.

### Human Verification Required

None for code verification (per `PROJECT.md` constraints, code-only verification applies during implementation; final visual likeness sign-off is performed manually by the user on staging/prod test shoots after milestone completion).

### Gaps Summary

No gaps found. All 5 Roadmap Success Criteria, all 9 Plan must-have truths, and all 6 requirements (`PIPE-01`..`PIPE-06`) are implemented, wired, and verified by passing automated tests, typecheck, lint, and formatting checks.

---

_Verified: 2026-12-10T11:24:00Z_
_Verifier: the agent (gsd-verifier)_
