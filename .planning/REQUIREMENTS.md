# Requirements: FamilyShoot — Identity & Likeness Quality Fix

**Defined:** 2026-12-10
**Core Value:** Every family member in a generated photo — especially in 3+ person group shoots — must clearly resemble their uploaded input photos without blending faces together.

## v1 Requirements

Requirements for this likeness-fix milestone. Each maps to roadmap phases.

### Reference Input & Crop Hygiene

- [x] **REF-01**: `FaceCropDialog` enforces `MIN_ZOOM = 1.0` cover-fit cropping so `#fbf8f3` cream letterbox bars can never be baked into uploaded reference photos
- [x] **REF-02**: `FaceCropDialog` promotes `"Use crop"` as the primary action, displays a head-and-shoulders framing guide, and warns when the cropped source resolution is below 512px
- [x] **REF-03**: `BulkAddPeopleDialog` no longer bypasses face framing/cropping (users review/crop or receive framing validation before finalizing bulk uploads)
- [x] **REF-04**: Server-side `saveReferencePhoto()` (`src/lib/storage.ts`) normalizes EXIF orientation and converts wide-gamut Display P3 images to sRGB (`.pipelineColorspace("rgb16").toColorspace("srgb")`) to prevent skin-tone shifts
- [x] **REF-05**: Upload pipeline enforces a minimum 256×256 resolution floor (for FLUX 3 compatibility) and eliminates double-lossy JPEG compression between client crop export and server persistence

### Identity-First Prompt Architecture

- [x] **PRMT-01**: `buildGenerationPrompt()` and `buildVariantPrompt()` front-load a concise Identity Lock (Subject Roster + dynamic 1-based Reference Index Map) at the top of every prompt, cutting competing framing/camera bloat
- [x] **PRMT-02**: Dynamic image-index mapping is derived directly from the exact ordered reference array sent to the provider, explicitly mapping `locationReferencePath` as environment-only (never as a person) and supporting multi-image ranges cleanly
- [x] **PRMT-03**: Multi-person prompts (3+ subjects) use named subject labels, deterministic left-to-right (or front/back) spatial placement slots, and explicit cross-subject anti-blending instructions
- [x] **PRMT-04**: Remove the destructive `Expression override:` block (`"Do not preserve the exact expression, smile shape, eyebrow tension, mouth shape..."`) and raw `expressionFlexibility=...` debug strings, replacing them with gentle natural-expression preservation
- [x] **PRMT-05**: Fix `stripCompositionLanguage()` so it never deletes `"readable faces"`, `"faces readable"`, `"evenly spaced"`, or `"without overlap"`, and deduplicate `theme.spec.camera` vs `Variant composition mode`
- [x] **PRMT-06**: Re-enable optional structured age / distinctive-feature anchors (`people.notes` in `roster-queries.ts` and Add/Edit person UI) and include explicit pet species/breed labels in prompts

### Multi-Person Framing, Model Quality & Pipeline Parity

- [x] **PIPE-01**: Pass `subjects` into `buildVariantPrompt()` so 3+ person shoots enforce `facePriority: "high"/"critical"`, eliminate `35–55%` distant environmental crops, and keep faces unobstructed front/three-quarter
- [x] **PIPE-02**: Bias 4+ person shoots toward `3:2` landscape framing (or staggered two-row composition when portrait `2:3` is explicitly requested) to maximize per-face pixel area
- [x] **PIPE-03**: Widen `OpenAIImageInput` (`version: 1` backward-compatible) and provider defaults to use `quality: "high"` globally across all Direct OpenAI and Replicate OpenAI shoots (explicitly never sending `input_fidelity` to `gpt-image-2` / `2.5-*`)
- [x] **PIPE-04**: Upgrade Nano Banana (`nanobanana`, `nano-banana-3`, `nano-banana-pro`) and FLUX 3 (`flux-3-image`) to `2K` / `2k` globally across all shoots, and fix `nano-banana-3` max-image cap from `10` to `14` in `src/lib/generate-queries.ts`
- [x] **PIPE-05**: Snapshot subject reference selfies to `generations/<id>/references/` for Replicate `current-prompt` shoots, unify subject ordering (`effectiveRoster` vs `referenceRoster`), and enforce `Theme.supportsPets`
- [x] **PIPE-06**: Restore Replicate refine parity in `src/lib/refine-queries.ts` and `src/lib/replicate/refine.ts` so refinements preserve subject reference photos, `generationMethod`, `referenceInputs`, and `slot.basePrompt`

### Theme Catalog & `vibe-reference` Hygiene

- [x] **CAT-01**: Audit and sanitize `src/lib/themes.ts` and `src/lib/theme-variations.ts` to replace face-degrading directives (`motion blur`, `soft focus`, `hotspot on faces`, `slatted shadow across faces`, `red-eye`, `sunglasses`, `turned away`, `cropped by edge`, `magazine retouch`) with face-safe equivalents
- [x] **CAT-02**: Remove roster/demographic leaks (`one kid`, `a retriever`, `the couple`, `second adult`) from `blurb`→`scene` fallbacks and consolidate duplicated safety negatives in theme prompts
- [x] **CAT-03**: De-contaminate `src/lib/vibe-reference.ts` so stranger-filled demo portraits no longer dominate `image 1` identity weight, and add per-slot pose/framing diversity so single-theme shoots stop sending 4 identical prompts/image arrays

## v2 Requirements

Deferred to future milestone. Tracked but not in current roadmap.

### Multi-Photo & Advanced Reference Handling

- **MREF-01**: Support uploading 2–3 angles per person in the Studio roster UI and passing multi-image ranges per subject
- **MREF-02**: Labeled overflow contact sheets when total reference images exceed model array caps (`> 10`–`14`)
- **MREF-03**: Client-side ML face detection & automatic framing warnings for multi-face uploads
- **MREF-04**: Per-model prompt dialect formatters tailored to GPT Image vs Nano Banana vs FLUX 3

## Out of Scope

| Feature | Reason |
|---------|--------|
| Adding new external AI models, face-swap APIs, or LoRA training | Strictly constrained to models already configured in the repo |
| Internal `/admin` A/B comparison UI | User will validate likeness via manual test shoots in staging/prod |
| Automated visual likeness benchmark requiring production customer photos | No live production DB or customer photo dataset available in this environment |
| Sending `input_fidelity` on OpenAI `gpt-image-2` / `2.5-*` | Verified HTTP 400 error in OpenAI API and `tests/openai-images.test.ts` |
| Unrelated codebase tech debt (Stripe webhooks, cleanup cron, DB indexes) | Stay focused on generation likeness quality |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| REF-01 | Phase 1 | Complete |
| REF-02 | Phase 1 | Complete |
| REF-03 | Phase 1 | Complete |
| REF-04 | Phase 1 | Complete |
| REF-05 | Phase 1 | Complete |
| PRMT-01 | Phase 2 | Complete |
| PRMT-02 | Phase 2 | Complete |
| PRMT-03 | Phase 2 | Complete |
| PRMT-04 | Phase 2 | Complete |
| PRMT-05 | Phase 2 | Complete |
| PRMT-06 | Phase 2 | Complete |
| PIPE-01 | Phase 3 | Complete |
| PIPE-02 | Phase 3 | Complete |
| PIPE-03 | Phase 3 | Complete |
| PIPE-04 | Phase 3 | Complete |
| PIPE-05 | Phase 3 | Complete |
| PIPE-06 | Phase 3 | Complete |
| CAT-01 | Phase 4 | Complete |
| CAT-02 | Phase 4 | Complete |
| CAT-03 | Phase 4 | Complete |

**Coverage:**
- v1 requirements: 20 total
- Mapped to phases: 20
- Unmapped: 0

---
*Requirements defined: 2026-12-10*
*Last updated: 2026-12-10 after roadmap creation*
