---
phase: 03-multi-person-framing-model-quality-pipeline-parity
plan: 02
subsystem: generation-pipeline
tags: [pipeline-parity, framing, supportsPets, snapshotting, refine, replicate, openai]
requires:
  - phase: 03-multi-person-framing-model-quality-pipeline-parity
    plan: 01
    provides: Subject-count-aware multi-person framing, staggered 2:3 two-row composition, and global High quality / 2K / 2k defaults
provides:
  - Unified subject ordering across current-prompt and vibe-reference when subjectIds is provided
  - Pre-credit Theme.supportsPets guard rejecting incompatible pet rosters before createGenerationRecord()
  - Automatic 4+ person photoshoot 2:3 -> 3:2 landscape bias (preserving explicit 2:3 overrides with staggered two-row framing)
  - nano-banana-3 14-image reference cap and Direct OpenAI quality: "high" job enqueue
  - Immutable Replicate current-prompt reference snapshotting via preserveSubjectReferences() to generations/<id>/references/
  - Full Replicate refine parity in refine-queries.ts (vibe-reference referenceInputs, current-prompt slot.basePrompt/exactPrompt/subjects) and replicate/refine.ts (subject reference URLs + quality high)
affects:
  - src/lib/generate-queries.ts
  - src/lib/refine-queries.ts
  - src/lib/replicate/refine.ts
  - src/lib/providers/types.ts
tech-stack:
  added: []
  patterns:
    - Deduplicated reference snapshotting via preserveSubjectReferences() with injectable copyImage hook
    - Injectable enqueueOpenAIJobs / scheduleOpenAIJobs options on startGeneration() for offline PGlite testing
    - Full PredictionSlot preservation in refine-queries.ts matching generate-queries.ts:parseSlots
key-files:
  created:
    - tests/pipeline-parity-refine.test.ts
  modified:
    - src/lib/generate-queries.ts
    - src/lib/refine-queries.ts
    - src/lib/replicate/refine.ts
    - src/lib/providers/types.ts
key-decisions:
  - Exported maxReferenceImagesForModel() and preserveSubjectReferences() from src/lib/generate-queries.ts and parsePredictionSlots() from src/lib/refine-queries.ts for direct unit testability while keeping all public API response shapes and credit-locking contracts unchanged
  - Preserved backward-compatible optional originalVariationPrompt parameter on runRegeneration() alongside new originalSlot parameter so existing callers and tests continue working without changes
patterns-established:
  - Replicate current-prompt shoots now snapshot subject selfies (and locationReferencePath when set) to generations/<id>/references/ and persist the snapshotted keys into subjectSnapshot before prediction dispatch, matching Direct OpenAI and vibe-reference immutability
  - Replicate refinements honor generationMethod === "vibe-reference" via saved referenceInputs and preserve slot.basePrompt, slot.exactPrompt, and subjects on current-prompt shoots
requirements-completed: [PIPE-02, PIPE-03, PIPE-04, PIPE-05, PIPE-06]
metrics:
  duration: 4m 50s
  completed: 2026-12-10
status: complete
actuals:
  tasks: 3
  commits: 0
  plan_head_before: 2a9357d252550e3db642c78ebf62180f02d1066f
  plan_head_after: 2a9357d252550e3db642c78ebf62180f02d1066f
---

# Phase 3 Plan 02: Orchestration Parity, Reference Snapshotting & Refine Parity Summary

**Unified subject ordering, pre-credit `supportsPets` enforcement, 4+ person `3:2` landscape bias, `nano-banana-3` 14-image cap, Direct OpenAI `quality: "high"` enqueue, immutable Replicate `current-prompt` reference snapshotting, and full Replicate refinement parity.**

## Performance

- **Duration:** 4m 50s (`2026-12-10T11:15:08Z` – `2026-12-10T11:19:58Z`)
- **Tasks:** 3 / 3 completed
- **Files created:** 1 (`tests/pipeline-parity-refine.test.ts`, 861 lines)
- **Files modified:** 4

## Accomplishments

1. **Task 1 (Tracer) — End-to-end orchestration parity & Replicate selfie snapshotting (`src/lib/generate-queries.ts`)**
   - Unified subject ordering via a single `orderedRoster` derived from `parsed.subjectIds` (removing the divergent `referenceRoster` branch) and threaded it through `buildReferenceOutputInputs`, `buildGenerationPrompt`, `buildGenerationPredictionPrompts`, `directInputs`, `subjectSnapshot`, `startMockGeneration`, and `createGenerationPredictions`.
   - Biased 4+ person photoshoots without `aspectOverride` or `customVibe` from `2:3` to `3:2` via `applyThemeAspectOverride(theme, "3:2")`, leaving explicit `2:3` overrides, `card` outputs, and `customVibe` untouched.
   - Enforced `Theme.supportsPets === false` against `plannedThemes` when any subject has `role === "pet"` strictly before `createGenerationRecord()` so unsupported shoots never deduct credits or create rows.
   - Extracted and updated `maxReferenceImagesForModel()` to allow `14` reference images for `nano-banana-3` alongside `nanobanana` and `nano-banana-pro` (keeping `10` for other models).
   - Upgraded Direct OpenAI `directInputs` to `quality: MODEL_CATALOG[modelId].gptImageQuality ?? "high"`.
   - Threaded `subjects: orderedRoster` into both `buildGenerationPredictionPrompts()` calls and `subjects` into `createSinglePrediction()` inside `retrySlot()`.
   - Added exported `preserveSubjectReferences()` copying subject selfies to `generations/<id>/references/subject-<n>-<m><ext>` and `locationReferencePath` to `generations/<id>/references/location<ext>`, updating `schema.generations.subjectSnapshot` (and `locationReferencePath` when set) before dispatching Replicate `current-prompt` predictions inside the credit-refund `.catch()` boundary.
   - Added optional injectable `copyImage`, `enqueueOpenAIJobs`, and `scheduleOpenAIJobs` hooks to `startGeneration()` options for offline PGlite verification.

2. **Task 2 — Replicate refine parity (`src/lib/refine-queries.ts`, `src/lib/replicate/refine.ts`, `src/lib/providers/types.ts`)**
   - `src/lib/providers/types.ts`: Extended `RefineArgs` with optional `subjects?: Subject[]` and `locationReferencePath?: string | null`.
   - `src/lib/replicate/refine.ts`: Appended `buildReferenceUrls(args.subjects, args.locationReferencePath)` to `input_images` alongside `baseImage`, upgraded `quality` from `"medium"` to `"high"`, and updated `buildRefinePrompt()` to map image 1 as the portrait to refine and images `2..N` as the original subject identity references when `subjects` is provided.
   - `src/lib/refine-queries.ts`: Fixed and exported `parsePredictionSlots()` to preserve `basePrompt`, `exactPrompt`, `variationPrompt`, `themeId`, `artStyleId`, `referenceInputIndex`, and `slotIndex` (sorted by `slotIndex`); updated `resolveOriginalSlot()` to return `slot`; updated `runRegeneration()` to support Replicate `vibe-reference` refinements via saved `referenceInputs` (with `saved.version === 1` fail-closed validation, `modelSlug`, `providerSettings`, `referenceInputUrls(saved)`, and `exactPrompt: true`) and Replicate `current-prompt` refinements preserving `slot.basePrompt`, `slot.exactPrompt`, `subjects`, and snapshotted reference URLs.

3. **Task 3 — Offline & PGlite regression suite (`tests/pipeline-parity-refine.test.ts`)**
   - Verified all 7 scenario groups offline with zero external network or R2 calls:
     1. `Theme.supportsPets === false` pre-credit guard (`stacked-love`, `film-noir`) with zero DB rows created.
     2. 4+ person `2:3` -> `3:2` bias vs explicit `2:3` override (staggered two-row guidance) vs 3-person `2:3` preservation.
     3. `nano-banana-3` 14-image cap vs `gpt-image-2` 10-image cap.
     4. Unified `subjectIds` ordering across prompt `Reference identity map` and persisted `subjectSnapshot`.
     5. Replicate `current-prompt` reference snapshotting of 3 subjects + `locationReferencePath` into `generations/<id>/references/`.
     6. Direct OpenAI (`openai-sunburst-medium`, `openai-flare-medium`) `quality: "high"`, `size: "1536x1024"`, ordered `imageKeys`, and zero `input_fidelity`.
     7. Full Replicate refine parity (`parsePredictionSlots`, `runRegeneration` for `current-prompt` and `vibe-reference`, and `replicate/refine.ts` `refineImage`).

## Verification Results

All automated checks passed with exit code `0`:
- **Tests (8 suites, 34 tests):** `node --import tsx --test tests/pipeline-parity-refine.test.ts tests/openai-refinement-mock.test.ts tests/openai-jobs.test.ts tests/openai-images.test.ts tests/multiperson-framing-quality.test.ts tests/generation-launch.test.ts tests/vibe-reference-generation.test.ts tests/identity-first-prompts.test.ts` — **34 pass, 0 fail, 0 skipped**.
- **TypeScript:** `npx tsc --noEmit` — **0 errors**.
- **ESLint:** `npx eslint src/lib/generate-queries.ts src/lib/refine-queries.ts src/lib/replicate/refine.ts src/lib/providers/types.ts tests/pipeline-parity-refine.test.ts` — **0 errors, 0 warnings**.
- **Prettier:** `npx prettier --check src/lib/generate-queries.ts src/lib/refine-queries.ts src/lib/replicate/refine.ts src/lib/providers/types.ts tests/pipeline-parity-refine.test.ts` — **all matched files use Prettier code style**.

## Deviations from Plan

- **Git commits skipped (environment constraint):** Git `user.name` and `user.email` are unset in this environment; per execution instructions, no git identity was fabricated and changes are left cleanly verified in the working tree (`commits: 0`).
- **Helper export for `maxImages` verification:** Extracted `maxReferenceImagesForModel()` in `src/lib/generate-queries.ts` so `PIPE-04`'s 14 vs 10 boundary can be directly asserted without tripping `MAX_SHOT_SUBJECTS = 8` in `startGeneration()`.

## Self-Check: PASSED

- All 5 created/modified files verified on disk.
- Zero stubs or TODOs introduced.
- All 34 tests, `tsc --noEmit`, `eslint`, and `prettier --check` passed cleanly.
