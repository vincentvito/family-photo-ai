# Roadmap: FamilyShoot — Identity & Likeness Quality Fix

## Overview

FamilyShoot's ~60% thumbs-down rate in 3+ person family shoots stems from compounding defects across reference preparation, prompt structure, subject-count-blind framing/model settings, and theme/`vibe-reference` prose—all fixable strictly within the existing configured Replicate and OpenAI models. This roadmap delivers four vertical, end-to-end verifiable phases following the data-flow dependency chain: clean sRGB cover-fit references first, then an identity-first prompt architecture, then multi-person framing, global high-quality/2K tuning and pipeline parity, and finally theme catalog and `vibe-reference` hygiene.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3, 4): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Reference Input & Crop Hygiene** - Enforce cover-fit head-and-shoulders cropping, Display P3→sRGB normalization, and single-encode resolution hygiene across client and server uploads (completed 2026-12-10)
- [x] **Phase 2: Identity-First Prompt Architecture** - Front-load a named, spatially anchored Identity Lock with dynamic image-index binding, natural expression preservation, and age/feature anchors (completed 2026-12-10)
- [x] **Phase 3: Multi-Person Framing, Model Quality & Pipeline Parity** - Make 3+ framing face-first, unlock global `quality: "high"` and `2K`/`2k` model defaults, and restore Replicate snapshotting and refine parity (completed 2026-12-10)
- [x] **Phase 4: Theme Catalog & `vibe-reference` Hygiene** - Sanitize face-degrading theme directives, eliminate roster leaks, and de-contaminate `vibe-reference` identity bleed with per-slot diversity (completed 2026-12-10)

## Phase Details

### Phase 1: Reference Input & Crop Hygiene
**Goal**: Users upload clean, cover-fit, sRGB-normalized head-and-shoulders reference photos without letterbox bars, double-JPEG degradation, or uncropped bulk bypasses
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: REF-01, REF-02, REF-03, REF-04, REF-05
**Success Criteria** (what must be TRUE):
  1. Cropping a reference photo in `FaceCropDialog` enforces `MIN_ZOOM = 1.0` cover-fit framing with a visible head-and-shoulders guide, presents `"Use crop"` as the primary action, and warns when the cropped source resolution is below 512px—never baking `#fbf8f3` cream letterbox bars into uploaded photos
  2. Adding people through `BulkAddPeopleDialog` routes uploads through framing/crop review or validation instead of bypassing face framing
  3. Server-side `saveReferencePhoto()` bakes EXIF orientation, converts Display P3 wide-gamut images to sRGB without skin-tone shifts, rejects images below 256×256, and eliminates double-lossy JPEG re-encoding between client export and R2 persistence
  4. Automated unit tests verify EXIF rotation, Display P3→sRGB conversion, 256px resolution-floor rejection, and letterbox-free crop invariants
**Plans**: 2/2 plans complete

Plans:
- [x] 01-01-PLAN.md — Server-side EXIF/sRGB/256px reference normalization, HTTP 400 finalize validation, shared cover-fit crop math, and hygiene tests
- [x] 01-02-PLAN.md — FaceCropDialog cover-fit & head-and-shoulders framing UX, BulkAddPeopleDialog Guided Framing Gate, and dialog DOM tests
**UI hint**: yes

### Phase 2: Identity-First Prompt Architecture
**Goal**: Every generated prompt front-loads a concise, named, spatially anchored Identity Lock with dynamic reference index binding while preserving natural expressions and face-readability rules
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: PRMT-01, PRMT-02, PRMT-03, PRMT-04, PRMT-05, PRMT-06
**Success Criteria** (what must be TRUE):
  1. Prompts from `buildGenerationPrompt()` and `buildVariantPrompt()` open with a concise Identity Lock (Subject Roster + 1-based Reference Index Map) derived directly from the exact ordered reference array sent to the provider, explicitly marking `locationReferencePath` as environment-only and supporting multi-image ranges
  2. Multi-person prompts (3+ subjects) assign named subject labels, deterministic left-to-right (or front/back) spatial placement slots, and explicit cross-subject anti-blending rules
  3. Generated prompts contain zero occurrences of the destructive `Expression override:` block or `expressionFlexibility=` debug strings (using gentle natural-expression preservation instead), and `stripCompositionLanguage()` retains `"readable faces"`, `"faces readable"`, `"evenly spaced"`, and `"without overlap"` while deduplicating `theme.spec.camera` vs `Variant composition mode`
  4. Users can provide optional structured age or distinctive-feature anchors (`people.notes`) in the Add/Edit person UI, and generated prompts include those anchors alongside explicit pet species/breed labels
  5. Automated unit and snapshot tests verify single-person, 3+ person, location-reference, age/feature anchor, and pet prompts offline via `previewGenerationPrompts()`
**Plans**: 2/2 plans complete

Plans:
- [x] 02-01-PLAN.md — Identity-First prompt architecture, dynamic 1-based reference index & location-ref binding, 3+ spatial placement & anti-blending, gentle natural expressions, face-readability preservation, and offline prompt tests
- [x] 02-02-PLAN.md — Re-enable optional sanitized people.notes across roster validation/queries and role-adaptive Age/Features & Species/Breed Studio UI with DOM tests
**UI hint**: yes

### Phase 3: Multi-Person Framing, Model Quality & Pipeline Parity
**Goal**: Multi-person (3+) shoots receive face-first framing, global high-quality / 2K model settings, immutable reference snapshots, and full refinement parity across both Replicate and Direct OpenAI paths
**Mode:** mvp
**Depends on**: Phase 2
**Requirements**: PIPE-01, PIPE-02, PIPE-03, PIPE-04, PIPE-05, PIPE-06
**Success Criteria** (what must be TRUE):
  1. `buildVariantPrompt()` accepts `subjects` so 3+ person shoots enforce `facePriority: "high"/"critical"`, eliminate `35–55%` distant environmental crops, keep faces unobstructed front/three-quarter, and bias 4+ person shoots toward `3:2` landscape framing (or staggered two-row composition when `2:3` portrait is explicitly requested)
  2. Direct OpenAI and Replicate OpenAI shoots default globally to `quality: "high"` via a backward-compatible `version: 1` `OpenAIImageInput` schema while explicitly never sending `input_fidelity` to `gpt-image-2` or `gpt-image-2.5-*`
  3. Nano Banana (`nanobanana`, `nano-banana-3`, `nano-banana-pro`) and FLUX 3 (`flux-3-image`) dispatch at `2K` / `2k` globally, and `nano-banana-3` supports up to 14 reference images instead of truncating at 10
  4. Replicate `current-prompt` shoots snapshot subject reference selfies to `generations/<id>/references/`, unify subject ordering (`effectiveRoster` vs `referenceRoster`), and enforce `Theme.supportsPets` before credit deduction
  5. Replicate refinements in `refine-queries.ts` and `replicate/refine.ts` preserve subject reference photos, `generationMethod`, `referenceInputs`, and `slot.basePrompt`, verified by automated provider and refine unit tests
**Plans**: 2/2 plans complete

Plans:
- [x] 03-01-PLAN.md — Subject-count-aware 3+/4+ framing (face-first crops, 2:3 staggered two-row rule) and global high-quality / 2K model defaults across OpenAI, Nano Banana, and FLUX 3
- [x] 03-02-PLAN.md — Pipeline orchestration parity (4+ 3:2 bias, supportsPets guard, nano-banana-3 14-image cap, unified subject ordering, Replicate selfie snapshotting) and full Replicate refine parity

### Phase 4: Theme Catalog & `vibe-reference` Hygiene
**Goal**: All themes, variations, and `vibe-reference` shoots are free of face-degrading directives, roster leaks, stranger-face identity dominance, and duplicate 4-slot prompts
**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: CAT-01, CAT-02, CAT-03
**Success Criteria** (what must be TRUE):
  1. Every entry in `src/lib/themes.ts` and `src/lib/theme-variations.ts` is free of face-degrading directives (`motion blur`, `soft focus`, `hotspot on faces`, `slatted shadow across faces`, `red-eye`, `sunglasses`, `turned away`, `cropped by edge`, `magazine retouch`), replaced with face-safe equivalents
  2. No theme `blurb`→`scene` fallback leaks hardcoded roster demographics (`one kid`, `a retriever`, `the couple`, `second adult`), and duplicated safety negatives in theme prompts are consolidated
  3. `src/lib/vibe-reference.ts` prevents stranger-filled demo portraits from dominating `image 1` identity weight and produces distinct per-slot pose/framing variations across all 4 slots of a single-theme shoot
  4. Automated catalog-hygiene and `vibe-reference` regression tests assert zero banned face-degrading directives, zero roster leaks, quarantined style-reference ordering, and 4 distinct slot prompts
**Plans**: 2/2 plans complete

Plans:
- [x] 04-01-PLAN.md — Sanitize face-degrading directives and roster leaks across themes.ts and theme-variations.ts, consolidate duplicated safety negatives in prompts.ts, and add full-catalog hygiene regression tests
- [x] 04-02-PLAN.md — De-contaminate vibe-reference.ts (selfie-first ordering, quarantined style demo Identity Lock, 4-slot pose/framing diversity), make preserveReferenceSelfies() order-safe, and expand vibe-reference regression tests

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Reference Input & Crop Hygiene | 2/2 | Complete    | 2026-12-10 |
| 2. Identity-First Prompt Architecture | 2/2 | Complete    | 2026-12-10 |
| 3. Multi-Person Framing, Model Quality & Pipeline Parity | 2/2 | Complete    | 2026-12-10 |
| 4. Theme Catalog & `vibe-reference` Hygiene | 2/2 | Complete    | 2026-12-10 |
