---
phase: 02-identity-first-prompt-architecture
plan: 01
subsystem: prompts
tags: [identity-lock, prompt-architecture, reference-index-map, spatial-placement, sanitization, pglite]
requires:
  - phase: 01-reference-input-crop-hygiene
    provides: Clean normalized reference inputs and crop hygiene
provides:
  - Front-loaded Identity Lock at token position 0 in buildGenerationPrompt() and buildVariantPrompt()
  - Deterministic 1-based buildReferenceIndexPlan() supporting multi-image ranges and environment-only locationReferencePath
  - Named subject labels with camera/WhatsApp filename fallbacks, 3+ spatial placement, and cross-subject anti-blending
  - Gentle natural-expression preservation without destructive expression-override blocks or raw debug metadata
  - Face-readability-preserving stripCompositionLanguage() and spec.camera framing deduplication via stripSpecCameraFraming()
  - people.notes hydration in loadRosterAsSubjects() and explicit pet species/breed labels
affects: [src/lib/prompts.ts, src/lib/replicate/generate.ts, src/lib/generate-queries.ts]
tech-stack:
  added: []
  patterns: [Identity-First Prompt Architecture, dynamic 1-based reference index planning, injectable resolveAdmin for offline PGlite testing]
key-files:
  created:
    - tests/identity-first-prompts.test.ts
  modified:
    - src/lib/prompts.ts
    - src/lib/replicate/generate.ts
    - src/lib/generate-queries.ts
    - tests/prompts.test.ts
    - tests/generation-prediction-prompts.test.ts
    - tests/custom-prompt-style.test.ts
decisions:
  - Used ASCII hyphen (` - `) in Identity Lock spatial/location lines so buildVariantPrompt() / buildCustomVariantPrompt() em-dash normalization never mutates basePrompt substrings
  - Added optional injectable `resolveAdmin?: () => Promise<boolean>` to startGeneration() and previewGenerationPrompts() so offline PGlite E2E tests run without Next.js request headers() context
  - Stripped full `<|...|>` special-token spans in sanitizePromptUserText() alongside bare `<|`, `|>`, markdown delimiters, control chars, and instruction-override prefixes
metrics:
  completed: "2026-12-10"
status: complete
---

# Phase 2 Plan 1: Identity-First Prompt Architecture Summary

Front-loaded named, spatially anchored Identity Lock with dynamic 1-based reference-image mapping, gentle natural-expression preservation, face-readability preservation, and `people.notes` hydration across both Replicate and Direct OpenAI `current-prompt` pipelines.

## What Was Built

1. **Identity-First Prompt Composer (`src/lib/prompts.ts`)**:
   - Exported `sanitizePromptUserText(raw, maxLength)` stripping ASCII control chars, line breaks, `<|...|>` special-token spans, markdown/delimiter runs (`"""`, ```` ``` ````, `###`, `<|`, `|>`), and leading/inline instruction-override prefixes (`ignore previous instructions`, `system:`, etc.), with hard length caps (`60` for names, `120` for notes).
   - Added `isUsableDisplayName()` to keep clean names (e.g., `Elena (adult)`, `Leo (child, 2-year-old toddler)`) while falling back to role counters (`adult 1`, `child 1`, `pet 1`) for raw camera/messaging filename stems (`IMG_4821`, `DSC...`, `PXL...`, `WhatsApp Image 2026 05 12 At 11.18.53`).
   - Upgraded `petLabel()` and subject identity formatting to inspect both `subject.name` and `subject.notes` for explicit species (`cat`, `dog`, `rabbit`, `bird`, `pet`) and breed/coat anchors (e.g., `Mochi (pet - cat, orange tabby)`, `Luna (pet - dog, golden retriever)`).
   - Exported `buildReferenceIndexPlan(subjects, locationReferencePath)` advancing a 1-based cursor strictly by `subject.referencePaths.length`, skipping 0-photo subjects without index drift, formatting multi-image ranges (`reference images 1-2`), and mapping `locationReferencePath` as an environment-only slot at `N+1`.
   - Added deterministic 3+ subject spatial placement (left/center/right for 3 subjects; back-row adults + front-row children/pets for 4+ mixed groups; numbered left-to-right for 4+ homogeneous groups) paired with explicit cross-subject anti-blending rules.
   - Exported `stripSpecCameraFraming(camera)` to strip conflicting crop/camera-distance/framing clauses from `theme.spec.camera` while keeping camera/lens/film optical character.
   - Refactored `buildGenerationPrompt()` to emit `Identity lock:` at character index 0 ahead of `Scene:`, `Style:`, `Camera and framing:`, and `Lighting:`.

2. **Identity-First Variant Composer (`src/lib/replicate/generate.ts`)**:
   - Refactored `buildVariantPrompt()` to extract the leading `Identity lock:` block and keep it at character index 0 ahead of `Variant composition mode:` and `Shot detail:`, deduplicating `Camera and framing:` via `stripSpecCameraFraming()` into `Camera and optics:`.
   - Updated `buildCustomVariantPrompt()` to place `basePrompt` (`Identity lock:` at index 0) at the top while preserving custom-scene precedence.
   - Removed the destructive `Expression override:` block and raw `expressionFlexibility=`/`expressionIntensity=` debug metadata (along with unused `CompositionMode` fields), replacing them with concise `Natural expressions:` preservation + scene-matched mood cues.
   - Exported and fixed `stripCompositionLanguage()` so `"readable faces"`, `"faces readable"`, `"evenly spaced"`, `"without overlap"`, and `"with slight natural face turns..."` are preserved without broken grammar (`standing clear`, `and .`).

3. **Pipeline Wiring (`src/lib/generate-queries.ts`)**:
   - Forwarded `{ locationReferencePath: parsed.locationReferencePath ?? null }` into both primary and per-slot `buildGenerationPrompt()` calls.
   - Hydrated `notes: person.notes ?? null` in `loadRosterAsSubjects()`.
   - Added optional injectable `resolveAdmin?: () => Promise<boolean>` on `startGeneration()` and `previewGenerationPrompts()` (defaulting to `isAdmin`) to enable offline PGlite E2E testing without Next.js `headers()`.

4. **Tests (`tests/identity-first-prompts.test.ts` + updated existing suites)**:
   - Updated `tests/prompts.test.ts`, `tests/generation-prediction-prompts.test.ts`, and `tests/custom-prompt-style.test.ts` to assert the new Identity-First contract.
   - Created `tests/identity-first-prompts.test.ts` covering PRMT-01 through PRMT-06, threat-model sanitization (T-02-01, T-02-02), and an offline PGlite `previewGenerationPrompts()` integration test.

## Verification Results

- `node --import tsx --test tests/prompts.test.ts tests/generation-prediction-prompts.test.ts tests/custom-prompt-style.test.ts tests/christmas-card-presets.test.ts tests/identity-first-prompts.test.ts tests/vibe-reference-generation.test.ts` — **56/56 passed**
- `npx tsc --noEmit` — **Passed** (0 errors)
- `npx eslint src/lib/prompts.ts src/lib/replicate/generate.ts src/lib/generate-queries.ts tests/prompts.test.ts tests/generation-prediction-prompts.test.ts tests/custom-prompt-style.test.ts tests/identity-first-prompts.test.ts` — **Passed** (0 warnings/errors)
- `npx prettier --check src/lib/prompts.ts src/lib/replicate/generate.ts src/lib/generate-queries.ts tests/prompts.test.ts tests/generation-prediction-prompts.test.ts tests/custom-prompt-style.test.ts tests/identity-first-prompts.test.ts` — **Passed**

## Deviations from Plan

1. **[Rule 2 - Security Enhancement]** Extended `sanitizePromptUserText()` to strip full `<|...|>` special-token spans (e.g., `<|endoftext|>`) in addition to bare `<|` / `|>` delimiters so token names inside delimiter pairs do not leak into the Identity Lock.
2. **[Rule 3 - Testability]** Added optional injectable `resolveAdmin?: () => Promise<boolean>` parameter to `startGeneration()` and `previewGenerationPrompts()` (defaulting to `isAdmin`) so `previewGenerationPrompts()` can be verified offline with PGlite outside a Next.js HTTP request context.
3. **[Environment Note — Git Commits]** Git `user.name` and `user.email` are unset in this environment; per execution instructions, no fabricated git identity was configured and changes are left cleanly verified in the working tree.

## Self-Check: PASSED

All 7 modified/created files exist, pass TypeScript typecheck, ESLint, Prettier, and all 56 automated tests.
