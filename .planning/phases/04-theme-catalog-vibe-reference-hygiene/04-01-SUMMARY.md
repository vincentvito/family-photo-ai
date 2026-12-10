---
phase: 04-theme-catalog-vibe-reference-hygiene
plan: 01
subsystem: prompts-and-theme-catalog
tags: [cat-01, cat-02, themes, theme-variations, prompts, hygiene]
requires:
  - phase: 02-identity-first-prompt-architecture
    provides: Front-loaded Identity Lock and Hard constraints prompt composer in src/lib/prompts.ts
provides:
  - Face-safe theme specs with roster-free spec.scene entries and deduplicated spec.style safety clauses across all 144 themes
  - Face-safe, cast-agnostic 4-slot variation prompts across all 576 variation entries
  - Exported consolidateSafetyLine() helper in src/lib/prompts.ts eliminating redundant universal safety negatives
  - Permanent offline catalog-hygiene regression suite in tests/theme-catalog-hygiene.test.ts
affects: [src/lib/themes.ts, src/lib/theme-variations.ts, src/lib/prompts.ts, tests/theme-catalog-hygiene.test.ts]
tech-stack:
  added: []
  patterns:
    - Pure safety-clause deduplication in buildGenerationPrompt() preserving qualified card/IP constraints
    - Explicit roster-free spec.scene overrides when UI marketing blurb mentions specific family roles or pets
key-files:
  created:
    - tests/theme-catalog-hygiene.test.ts
  modified:
    - src/lib/prompts.ts
    - src/lib/themes.ts
    - src/lib/theme-variations.ts
key-decisions:
  - Keep UI marketing blurbs intact while supplying explicit roster-free spec.scene entries on themes whose blurbs mention specific roles or pets (vintage-polaroid, orchard-picking, lake-house, watercolor-storybook, card-fathers-day).
  - Deduplicate only bare universal negatives (no logos, no brand logos, no watermark(s), bare no text) in consolidateSafetyLine() so qualified card greeting rules and IP/brand-safety clauses remain intact.
metrics:
  tasks: 3
  files_modified: 4
  completed: "2026-12-10"
status: complete
actuals:
  tasks: 3
  commits: 0
  plan_head_before: "2a9357d252550e3db642c78ebf62180f02d1066f"
  plan_head_after: "2a9357d252550e3db642c78ebf62180f02d1066f"
---

# Phase 4 Plan 01: Theme Catalog Hygiene Summary

Eliminated all audited face-degrading directives and hardcoded roster/demographic leaks across all 144 themes and 576 variation prompts, consolidated universal safety negatives in `src/lib/prompts.ts`, and added a full-catalog automated hygiene test suite.

## What Was Built

1. **Consolidated safety negative handling (`src/lib/prompts.ts`):**
   - Added and exported `consolidateSafetyLine(specSafety?: string | null): string | null` to strip bare universal clauses (`no logos`, `no brand logos`, `no watermark(s)`, bare `no text`) already stated in `Hard constraints:`, while strictly preserving qualified text rules (e.g. `no text except the user-supplied greeting`, `no readable text`) and theme/IP safety clauses (`no stationery mockup`, `no franchise characters`, `no celebrity likeness`, `no frightening imagery`, `no fixed sample names`).
   - Updated `buildGenerationPrompt()` to emit `Safety:` only when `consolidateSafetyLine(spec.safety)` returns non-null, removing redundant fallback repetition while keeping all 10 Christmas card presets emitting their card-specific `Safety:` line.

2. **Face-safe, roster-free theme catalog (`src/lib/themes.ts`):**
   - Sanitized face-degrading directives across `vintage-polaroid`, `film-noir`, `y2k-disposable`, `pop-icon-stage-portrait`, `runway-editor-in-chief-family-editorial`, `summer-color-pop-studio`, `back-to-school-storybook-morning`, `halloween-night-95`, `trick-or-treat-chaos`, and `card-christmas-matching-pajamas` (replacing `motion blur`, `soft focus`, `out of focus`, `hotspot on faces`, `slatted shadow across faces`, `no fill`, `crushed blacks`, `red-eye`, `sunglasses`, `magazine retouch`, and `fedora-inspired hat` with face-safe equivalents).
   - Added explicit roster-free `spec.scene` entries to `vintage-polaroid`, `orchard-picking`, `lake-house`, `watercolor-storybook`, and `card-fathers-day`, updated `card-save-the-date` lighting (`backlighting the subjects`), and made `pop-icon-stage-portrait` wardrobe cast-agnostic.
   - Stripped duplicated `no logos / no text / no watermark` clauses from `spec.style` on `pop-icon-stage-portrait`, `runway-editor-in-chief-family-editorial`, `summer-color-pop-studio`, `whimsical-adventure-postcard`, and `disney-world`.

3. **Face-safe, cast-agnostic variation prompts (`src/lib/theme-variations.ts`):**
   - Sanitized all audited face-degrading directives and roster leaks across `golden-hour-beach[0]`, `vintage-polaroid[0,2,3]`, `leibovitz-studio[1]`, `stacked-love[1,3]`, `pop-icon-stage-portrait[0,2]`, `noughties-family-throwback[3]`, `summer-color-pop-studio[3]`, `toy-box-keepsake-portrait[1]`, `national-geographic[0]`, `film-noir[0,1]`, `new-york-city[3]`, `slim-aarons[3]`, `y2k-disposable[1]`, `disney-world[1]`, and `card-fathers-day[0]`.
   - Preserved 4-slot length, `Label: description` format, and intentional `iconic-crosswalk-album-cover` walking cues.

4. **Full-catalog hygiene regression suite (`tests/theme-catalog-hygiene.test.ts`):**
   - Audits all 144 `THEMES` (`spec.scene ?? theme.blurb`, `style`, `camera`, `lighting`, `composition`, `safety`, and composed `buildGenerationPrompt()` output) and all 576 `THEME_VARIATION_PROMPTS` entries for zero banned face-degrading directives and zero roster leaks.
   - Unit-tests `consolidateSafetyLine()` and verifies no duplicated `logos`/`watermark` repetition across representative themes while card presets retain their `Safety:` constraints.

## Verification Results

- `node --import tsx --test tests/theme-catalog-hygiene.test.ts tests/prompts.test.ts tests/identity-first-prompts.test.ts tests/christmas-card-presets.test.ts tests/generation-prediction-prompts.test.ts` — **44/44 passed (0 failed)**
- `npx tsc --noEmit` — **passed (0 errors)**
- `npx eslint src/lib/themes.ts src/lib/theme-variations.ts src/lib/prompts.ts tests/theme-catalog-hygiene.test.ts` — **passed (0 errors/warnings)**
- `npx prettier --check src/lib/themes.ts src/lib/theme-variations.ts src/lib/prompts.ts tests/theme-catalog-hygiene.test.ts` — **passed (all matched files formatted)**

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Sanitized `film-noir[0]` variation phrase `"venetian shadows cutting across faces"`**
- **Found during:** Task 2 audit of `src/lib/theme-variations.ts`
- **Issue:** `film-noir[0]` still directed `"venetian shadows cutting across faces"`, contradicting CAT-01 face-readability hygiene alongside `film-noir` lighting and `film-noir[1]`.
- **Fix:** Updated `film-noir[0]` to `"venetian shadows across the background wall with clearly lit faces"` and added a matching regex check in `tests/theme-catalog-hygiene.test.ts`.
- **Files modified:** `src/lib/theme-variations.ts`, `tests/theme-catalog-hygiene.test.ts`

### Git Commit Note

Git `user.name` and `user.email` are unset in this environment; per execution instructions, no git identity was fabricated and changes were left cleanly verified in the working tree without committing.

## Self-Check: PASSED

- Verified files exist: `src/lib/prompts.ts`, `src/lib/themes.ts`, `src/lib/theme-variations.ts`, `tests/theme-catalog-hygiene.test.ts`
- Verified `04-02-PLAN.md` files (`src/lib/vibe-reference.ts`, `src/lib/generate-queries.ts`, `tests/vibe-reference-generation.test.ts`) were not touched by this execution.
- All 44 tests, `tsc --noEmit`, `eslint`, and `prettier --check` passed.
