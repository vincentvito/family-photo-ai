# Project Research Summary

**Project:** FamilyShoot — Identity & Likeness Quality Fix
**Domain:** Brownfield Next.js Multi-Provider AI Family Portrait Pipeline (Multi-Person 3+ Identity Preservation)
**Researched:** 2026-12-10
**Confidence:** HIGH

## Executive Summary

FamilyShoot is an existing Next.js 16 / React 19 multi-provider AI portrait application that fans out 4-variant portrait shoots across 10 already-configured models on Replicate (`openai/gpt-image-2`, `openai/gpt-image-2.5-sunburst/flare`, `google/nano-banana-2/3/pro`, `black-forest-labs/flux-3-image`) and Direct OpenAI (`POST /v1/images/edits`). Forensic code audit across the entire upload, crop, prompt-assembly, and provider-dispatch pipeline confirms that FamilyShoot's multi-person (3+) face blending and ~60% thumbs-down rate are **not** caused by missing external face-swap models, but by compounding self-inflicted defects in reference preparation, prompt architecture, subject-count-blind framing, and model quality throttling.

The recommended approach—strictly keeping the already-configured Replicate and OpenAI models and `sharp@0.35.6` with zero new ML dependencies—is a four-stage surgical fix: (1) harden client/server reference preparation (cover-fit 4:5 head-and-shoulders crops with no letterbox padding, Display P3→sRGB color conversion, single-encode JPEG hygiene, and minimum-resolution guards); (2) rebuild the `current-prompt` architecture to front-load a concise, named, spatially anchored Identity Lock with dynamic image-index mapping and remove the destructive `Expression override:` boilerplate and `stripCompositionLanguage()` face-rule deletions; (3) make framing and provider parameters subject-count-aware for 3+ people (tighter waist-up/three-quarter crops, `3:2` landscape bias for 4+, unlocking `quality: "high"` on OpenAI Direct and `2K` where supported on Nano Banana, plus Replicate selfie-snapshotting and refine parity); and (4) sanitize face-degrading directives across `themes.ts`/`theme-variations.ts` and de-conflict stranger-face bleed in `vibe-reference` mode.

Two critical technical risks must be respected throughout execution. First, **do NOT add `input_fidelity` to OpenAI `gpt-image-2` or `gpt-image-2.5-*` requests**—reconciling an internal research conflict, both codebase tests (`tests/openai-images.test.ts:48`) and OpenAI's Images Edits API confirm `input_fidelity` is a legacy `gpt-image-1`/`1.5` parameter that returns HTTP 400 on 2.5 models; fidelity is controlled instead by model choice (`sunburst` vs `flare`) and `quality` tier (`medium` vs `high`). Second, all reference-prep and prompt-assembly changes must run *before* `createGenerationRecord()` (preserving the atomic credit ledger and `pg_advisory_xact_lock` contract) and keep persisted `image_jobs.input` / `generations.referenceInputs` (`version: 1`) schemas strictly backward-compatible.

---

## Key Findings

### Recommended Stack

Keep the entire existing runtime and all 10 configured models unchanged ([STACK.md](file:///Users/matteo/Desktop/family%20shoot/.planning/research/STACK.md)). Every configured model natively accepts arrays of individual reference images (10 on FLUX 3 and current app OpenAI cap, 14 on Nano Banana, 16 on OpenAI Direct), which easily accommodates `MAX_SHOT_SUBJECTS = 8` + 1 demo/location reference without resorting to composite contact sheets.

**Core technologies & verified constraints:**
- **`sharp@0.35.6` (`src/lib/storage.ts`, `src/lib/openai/jobs.ts`)**: Sole server-side image processor (no face-detection/ML packages installed). Sufficient for EXIF `.rotate()`, Display P3→sRGB normalization (`.pipelineColorspace("rgb16").toColorspace("srgb")`), metadata resolution-floor enforcement (`>= 256px` for FLUX 3 compatibility, `< 512px` warning), and avoiding double-lossy JPEG re-encoding.
- **OpenAI Direct (`gpt-image-2.5-sunburst`, `gpt-image-2.5-flare` via native `fetch` + `FormData`)**: Currently locked to `quality: z.literal("medium")` in `src/lib/openai/image-input.ts`. **Reconciled API constraint:** Do **not** send `input_fidelity` (verified absent in `tests/openai-images.test.ts:48`; throws HTTP 400 on 2.5). Unlock `quality: "high"` and prefer `sunburst` over `flare` for 3+ subject precision.
- **Replicate OpenAI (`gpt-image-2`, `gpt-image-2-high`, `gpt-image-2.5-sunburst/flare`)**: App default fallback is `gpt-image-2` at `quality: "medium"`. Use `quality: "high"` / `sunburst` where budget permits for 3+ subjects; preserve subject references in `src/lib/replicate/refine.ts` (currently sends only `[baseImage]`).
- **Replicate Google Nano Banana (`nanobanana`, `nano-banana-3`, `nano-banana-pro`)**: Supports up to 14 `image_input` references (fix `src/lib/generate-queries.ts:309` where `nano-banana-3` currently falls into the `10` cap). ~5-subject likeness sweet spot; `1K` starves small faces in 3+ group shots while `2K` (`nano-banana-pro` or bumped `resolution`) provides ~4× pixel area per face.
- **Replicate BFL FLUX 3 Image (`flux-3-image`)**: Hard-capped at 10 `images`, minimum `256×256` per input; currently `resolution: "1k"` (supports `"1.5k"` / `"2k"`). Requires explicit 1-indexed image-to-subject role assignment in prompts.

### Expected Features

Seven verified root causes in the current app explain multi-person likeness loss ([FEATURES.md](file:///Users/matteo/Desktop/family%20shoot/.planning/research/FEATURES.md)). *Note: `FEATURES.md`'s suggestion to wire `input_fidelity: "high"` on OpenAI Direct is superseded by the verified `STACK.md` / `PITFALLS.md` / `tests/openai-images.test.ts` evidence above.*

**Must have (table stakes for v1):**
- **Letterbox-free 4:5 head-and-shoulders crop UX** — raise `FaceCropDialog` `MIN_ZOOM` from `0.82` to `1.0` (eliminating `#fbf8f3` cream bars), promote `"Use crop"` over `"Use full photo"`, add a head-and-shoulders framing overlay, and warn on low-res crops (`< 512px`).
- **sRGB color + EXIF normalization & single-encode hygiene** — bake EXIF rotation and convert iPhone Display P3 to sRGB in `saveReferencePhoto()`; prevent double JPEG compression (`0.92` canvas → `88` server).
- **Identity-first prompt ordering & dynamic image-index registry** — move Subject Roster, Reference Index Map, and Spatial Placement to the top of every prompt; build indices dynamically from the exact ordered image array (explicitly mapping `locationReferencePath` as environment-only).
- **Named subjects + spatial left-to-right placement + anti-blending** — replace anonymous `adult 1, adult 2, child 1` labels with names/handles and concrete left-to-right (or front/back) slots for 3+ subjects, plus explicit cross-subject anti-blending language.
- **Gentle expression adaptation & intact face-readability rules** — remove `Expression override:` (`"Do not preserve the exact expression, smile shape, eyebrow tension, mouth shape..."`) and raw `expressionFlexibility=...` debug strings; stop `stripCompositionLanguage()` from deleting `"readable faces"` and `"without overlap"`; deduplicate `spec.camera` vs `Variant composition mode`.
- **Theme & variation sanitization** — remove face-degrading directives (`motion blur`, `soft focus`, `hotspot on faces`, `slatted shadow across faces`, `red-eye`, `sunglasses`, `turned away`, `cropped by edge`, `magazine retouch`) and roster leaks in `blurb`→`scene` fallbacks across `themes.ts` and `theme-variations.ts`.

**Should have (high-leverage v1 differentiators):**
- **Structured age / distinctive-feature anchors** — re-enable `people.notes` (currently stripped in `roster-queries.ts:14-22`) as optional age band / distinctive feature (e.g., toddler age, glasses, beard) so babies aren't aged up and traits don't jump between family members.
- **`vibe-reference` slot & quarantine fix** — stop putting stranger-filled demo portraits in `image 1` with zero per-slot variation; quarantine style references explicitly and add per-slot pose/framing diversity.
- **Subject-count-aware framing & quality escalation** — tighter waist-up/three-quarter crops, `3:2` landscape bias for 4+ subjects, and `quality: "high"` / `2K` tuning for 3+ shoots.

**Defer (v2+ / follow-up):**
- **Multi-angle 2–3 photos per person** — DB schema and `Subject.referencePaths` already support it, and the dynamic index registry should be built range-ready, but multi-photo roster UX across 4 dialogs is best shipped after single-ref likeness is validated.
- **Labeled overflow contact sheets** (`> 10` total refs) — only relevant once multi-photo-per-person is enabled; never use as default for 1-photo-per-person shoots.
- **Per-model prompt dialect formatters & client-side ML face detection** — valuable progressive enhancements after the unified prompt contract is proven.

**Explicit anti-features (do NOT build):** Default composite contact sheets, tight passport head-only crops, beautification/`"magazine retouch"` language, repeated long negative-prompt lists, external face-swap/LoRA models, or multi-turn sequential person-by-person compositing.

### Architecture Approach

FamilyShoot has no composite/reference-sheet assembly; all providers transmit ordered arrays of individual references—public R2 URLs for Replicate and private R2 byte Blobs for Direct OpenAI ([ARCHITECTURE.md](file:///Users/matteo/Desktop/family%20shoot/.planning/research/ARCHITECTURE.md)). Two separate prompt pipelines exist (`current-prompt` default vs `vibe-reference`), and both feed into an atomic credit gate (`createGenerationRecord()`) before branching to Replicate predictions or OpenAI `image_jobs`.

**Major pipeline components & key architectural fixes:**
1. **Upload, Crop & Normalization (`FaceCropDialog.tsx`, `BulkAddPeopleDialog.tsx`, `/api/upload/finalize`, `storage.ts`, `roster-queries.ts`)**: Enforce cover-fit cropping, close the `BulkAddPeopleDialog` uncropped bypass, normalize to sRGB without double-JPEG loss, and add resolution-floor validation without breaking the `{ photo }` API contract.
2. **Reference Selection, Ordering & Snapshotting (`generate-queries.ts`, `vibe-reference.ts`, `openai/jobs.ts`)**: Unify `effectiveRoster` vs `referenceRoster` ordering across both methods, snapshot selfies to `generations/<id>/references/` for Replicate `current-prompt` (matching OpenAI and `vibe-reference`), and fix `nano-banana-3` max-image cap.
3. **Prompt Assembly & 4-Variant Expansion (`prompts.ts`, `replicate/generate.ts`, `themes.ts`, `theme-variations.ts`, `vibe-reference.ts`)**: Refactor `buildGenerationPrompt()` + `buildVariantPrompt()` around a front-loaded Identity Lock, dynamic image-index map (including `locationReferencePath`), subject-count-aware composition lanes, and sanitized themes; add per-slot variation to `vibe-reference`.
4. **Provider Dispatch & Refinement (`openai/image-input.ts`, `openai/images.ts`, `replicate/generate.ts`, `refine-queries.ts`, `replicate/refine.ts`)**: Widen `OpenAIImageInput` (`version: 1` backward-compatible) to allow `quality: "high"`, tune Replicate per-model resolution/quality for 3+ subjects, and fix Replicate refine parity so it preserves `generationMethod`, `referenceInputs`, `basePrompt`, and subject reference photos.

### Critical Pitfalls

Ranked by combined likelihood × impact on 3+ person likeness ([PITFALLS.md](file:///Users/matteo/Desktop/family%20shoot/.planning/research/PITFALLS.md)):

1. **P1: Prompt token dilution + destructive `Expression override:`** (100% of `current-prompt` shoots) — Identity map is buried ~250–350 tokens deep while the closing high-recency block tells the model *"Do not preserve the exact expression, smile shape, eyebrow tension, mouth shape..."* plus raw `expressionFlexibility=...` debug strings. **Avoid:** Front-load identity mapping, cut prompt length by 50–60%, and replace the override with gentle natural-expression preservation.
2. **P2: Nameless, un-anchored `Reference identity map` + unmapped `locationReferencePath`** (100% of 3+ shoots) — Generic `adult 1 / adult 2 / child 1` labels without spatial slots cause sibling/parent blending; appending `locationReferencePath` as image N+1 while telling the model `"Each reference image represents one distinct subject"` injects ghost faces. **Avoid:** Dynamically map every image slot by 1-based index with subject names, spatial left-to-right slots, and explicit environment-only labeling for `locationReferencePath`.
3. **P3: Model quality/resolution throttling & the `input_fidelity` HTTP 400 trap** — `quality: "medium"` hardcoded on OpenAI Direct and default `gpt-image-2`, plus `1K` resolution on Nano Banana 2/3 & FLUX 3, leaves 40–70px per face in 4–6 person shots. **Avoid:** Unlock `quality: "high"` (prefer `sunburst`) and `2K` on Nano Banana for 3+ subjects—and **never** pass `input_fidelity` to `gpt-image-2` / `2.5-*`.
4. **P4: Subject-count-blind framing & `2:3` vertical crowding** — `buildVariantPrompt()` ignores `subjects.length`, applying `35–55%` distant environmental crops and narrow `2:3` framing to 4–8 person shoots. **Avoid:** Pass `subjects` into `buildVariantPrompt()`, enforce `facePriority: "high"/"critical"` and waist-up/three-quarter framing for 3+, and bias 4+ shoots toward `3:2` landscape.
5. **P5 & P6: Stranger-face bleed in `vibe-reference` + reference upload/crop defects** — `vibe-reference` puts a stranger-filled demo photo in `image 1` with 4 identical slots; `FaceCropDialog` bakes `#fbf8f3` bars at `MIN_ZOOM = 0.82`, allows uncropped group photos, and double-compresses JPEGs. **Avoid:** Enforce `MIN_ZOOM = 1.0`, sRGB single-encode, and never put crisp stranger faces in slot 1.

---

## Implications for Roadmap

Based on pipeline dependencies, blast-radius isolation, and root-cause priority, structure the milestone into **4 core phases**:

### Phase 1: Reference Input & Crop Hygiene (Client + Server)
**Rationale:** Garbage-in = garbage-out. Fixing reference quality first ensures all subsequent prompt and model tests evaluate clean, sRGB, properly framed faces—and touches only the upload/crop boundary with zero risk to credits or generation schemas.
**Delivers:**
- `FaceCropDialog.tsx`: `MIN_ZOOM = 1.0` (remove `#fbf8f3` letterbox padding), promote `"Use crop"` to primary CTA, add head-and-shoulders framing guide, warn on low-res source crops (`< 512px`), and avoid lossy pre-compression (e.g., high-quality export coordinated with server).
- `BulkAddPeopleDialog.tsx`: close the uncropped bypass (route through crop/framing review or enforce server-side framing/quality checks).
- `storage.ts` & `/api/upload/finalize`: bake EXIF `.rotate()`, add `.pipelineColorspace("rgb16").toColorspace("srgb")` (fixing iPhone Display P3 skin-tone shifts), enforce `>= 256px` floor (FLUX 3 requirement) + `< 512px` warning, and eliminate double-lossy JPEG re-encoding.
**Addresses:** Table Stakes A (Reference Photo Preparation).
**Avoids:** P6 (letterbox bars, group-photo leakage, double-JPEG degradation, P3 color shifts).

### Phase 2: Identity-First Prompt Architecture & Dynamic Index Binding
**Rationale:** Directly eliminates P1, P2, and P7—the highest-impact defects affecting 100% of `current-prompt` shoots—and establishes the dynamic image-index registry that all downstream framing, location-ref, and future multi-photo work depends on. Verifiable offline at zero API cost via `previewGenerationPrompts()` and `PROMPT_DEBUG_ONLY=1`.
**Delivers:**
- `prompts.ts` & `replicate/generate.ts`: Front-loaded Identity Lock (Subject Roster + dynamic 1-based Reference Index Map + deterministic left-to-right / front-back spatial placement for 3+ subjects + explicit anti-blending language).
- Dynamic index mapping built from the exact ordered image array, explicitly mapping `locationReferencePath` as environment-only (and range-ready for future multi-photo per person).
- Removal of `Expression override:` anti-preservation block and `expressionFlexibility=...` debug strings, replaced with gentle natural-expression preservation.
- Fix `stripCompositionLanguage()` so it never deletes `"readable faces"`, `"faces readable"`, `"evenly spaced"`, or `"without overlap"`, and deduplicate `spec.camera` vs `Variant composition mode` (cutting prompt bloat by ~50–60%).
- Optional structured age / distinctive-feature anchor (`people.notes` re-enabled in `roster-queries.ts` + Add/Edit person dialogs) and improved pet species labeling.
**Addresses:** Table Stakes B (Identity-first ordering, dynamic index mapping, spatial anchoring, anti-blending, gentle expression adaptation) + Age/Feature Anchors differentiator.
**Avoids:** P1 (token dilution & expression sabotage), P2 (nameless map & unmapped location ref), P7 (face-rule deletion), P9 (baby/child age-averaging & generic `"pet 1"`).

### Phase 3: Subject-Count-Aware Framing, Model Quality Tuning & Pipeline Parity
**Rationale:** With clean references and identity-first prompts in place, 3+ person shoots still lose likeness if faces receive only 40–70px of canvas area or if provider/refine paths drift. Grouping framing adaptation, provider parameter tuning, and snapshotting/refine parity keeps all orchestration changes cohesive and safely guarded before `createGenerationRecord()`.
**Delivers:**
- Subject-count-aware `buildVariantPrompt()` (`subjects` passed in): for `3+` subjects, enforce `facePriority: "high"/"critical"`, eliminate `35–55%` distant environmental crops, enforce unobstructed front/3/4 faces, and bias `4+` shoots toward `3:2` landscape (or staggered two-row in `2:3`).
- Backward-compatible `OpenAIImageInput` (`version: 1`) schema widening to allow `quality: "high"` (preferring `gpt-image-2.5-sunburst` for 3+ subjects; explicitly **no** `input_fidelity` param), plus `nano-banana-3` max-image fix (`14`) and `2K` / `1.5k–2k` evaluation for 3+ shoots on Nano Banana / FLUX 3.
- Pipeline parity: snapshot selfies to `generations/<id>/references/` for Replicate `current-prompt`, unify subject ordering (`effectiveRoster` vs `referenceRoster`), enforce `Theme.supportsPets`, and fix `refine-queries.ts` / `replicate/refine.ts` to preserve subject references, `generationMethod`, and `basePrompt`.
**Addresses:** Multi-person pixel density, provider/refine parity, cost-aware quality escalation.
**Avoids:** P3 (quality/resolution throttling & `input_fidelity` HTTP 400), P4 (`2:3` vertical crowding), P9 (`supportsPets` ignored & refine dropping references).

### Phase 4: Theme Catalog Hygiene, `vibe-reference` De-Contamination & Empirical Verification
**Rationale:** Once the core pipeline and framing are rock-solid, remaining theme-specific failures (~30% of catalog) and `vibe-reference` identity bleed can be cleanly audited, sanitized, and empirically validated on real 3–6 person test families without confounding variables.
**Delivers:**
- `themes.ts` & `theme-variations.ts`: audit and replace face-degrading directives (`motion blur`, `soft focus`, `hotspot on faces`, `slatted shadow across faces`, `red-eye`, `sunglasses`, `turned away`, `cropped by edge`, `magazine retouch`) with face-safe equivalents; remove roster/demographic leaks from `blurb`→`scene` fallbacks; consolidate duplicated safety negatives.
- `vibe-reference.ts`: mitigate stranger-face bleed (quarantine/reorder demo image out of primary identity weight) and add per-slot variation so single-theme shoots don't send 4 identical prompts/image arrays.
- End-to-end verification suite: offline prompt snapshot tests (`PROMPT_DEBUG_ONLY=1`) + live side-by-side likeness evaluation on 3–6 person families (including babies/children and pets) across configured models.
**Addresses:** Theme/Identity separation, `vibe-reference` de-confliction, empirical likeness validation.
**Avoids:** P5 (stranger face bleed & zero slot diversity in `vibe-reference`), P8 (face-destroying theme prose).

### Phase Ordering Rationale

- **Input → Prompt → Framing/Params → Catalog/Validation** follows the exact data-flow dependency chain (`Client Crop → R2 Storage → Prompt Assembly → Provider Dispatch`), ensuring each layer is verified clean before tuning the next.
- **Zero-cost offline verification first:** Phase 2 can be exhaustively unit-tested and inspected via `previewGenerationPrompts()` and `PROMPT_DEBUG_ONLY=1` before spending API credits in Phases 3–4.
- **Protected contracts preserved:** Credit locking (`createGenerationRecord()`), `{ photo }` / `{ generationId }` API responses, and `version: 1` persisted job schemas remain untouched or strictly additive across all four phases.

### Research Flags

Phases likely needing targeted verification during planning:
- **Phase 3 (Model Quality & Cost Budget):** Confirm exact Replicate pricing/latency impact of `2K` on `nanobanana` / `nano-banana-3` and `"1.5k"`/`"2k"` on `flux-3-image`, plus OpenAI Direct token cost for `quality: "high"` on `gpt-image-2.5-sunburst`, before deciding whether to enable high quality globally or conditionally for `subjects.length >= 3`.
- **Phase 4 (`vibe-reference` Slot Reordering):** Empirically test whether moving subject selfies ahead of the style demo (`[...selfieKeys, demo.key]`) or using blurred-face/style-only references yields better style adherence without stranger-face bleed on both OpenAI Direct and Replicate.

Phases with standard, well-verified patterns (skip `/gsd-plan-phase --research-phase`):
- **Phase 1 (Reference Input & Crop Hygiene):** Fully verified from `FaceCropDialog.tsx`, `BulkAddPeopleDialog.tsx`, and `sharp@0.35.6` docs; deterministic implementation.
- **Phase 2 (Identity-First Prompt Architecture):** Every broken line in `prompts.ts`, `replicate/generate.ts`, and `roster-queries.ts` is already pinpointed; deterministic refactor with unit tests.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All 10 models, `sharp@0.35.6`, Replicate/OpenAI payloads, and `input_fidelity` absence verified directly from source files, `tests/openai-images.test.ts`, and provider docs. |
| Features | HIGH | All 7 root causes traced to exact file/line numbers; table stakes and anti-features align across all 4 research files (with `input_fidelity` conflict reconciled). |
| Architecture | HIGH | Complete end-to-end data flow, parity matrix, and protected credit/schema contracts verified directly from workspace source code. |
| Pitfalls | HIGH | Forensic audit with exact line citations and ranked likelihood × impact across all configured provider paths. |

**Overall confidence:** HIGH

### Gaps to Address

- **Per-shoot cost ceiling for `quality: "high"` / `2K`:** Decide during Phase 3 planning whether high quality / `2K` applies to all shoots or only `subjects.length >= 3` (balancing unit economics vs likeness lift).
- **`replicate/refine.ts` active call sites:** Verify during Phase 3 whether legacy `src/lib/replicate/refine.ts` (which drops all subject references) is still reachable from any UI/API route vs `src/lib/refine-queries.ts`, and either upgrade or remove it.
- **Existing roster photos in R2:** Existing users already have cropped/uncropped photos in `uploads/<personId>/` (some potentially with `#fbf8f3` bars or Display P3 profiles). Decide in Phase 1 whether to handle them lazily (e.g., prompt users to re-crop on next shoot or normalize on read) vs only fixing new uploads.
- **Full `themes.ts` & `theme-variations.ts` catalog sweep:** Research audited representative themes and keyword hits (~30% affected); Phase 4 planning should run an automated regex/keyword audit over every entry in both files so no face-degrading or roster-leaking string is missed.

---

## Sources

### Primary (HIGH confidence — Workspace Source & Official Specs)
- [STACK.md](file:///Users/matteo/Desktop/family%20shoot/.planning/research/STACK.md) — `package.json`, `src/lib/replicate/models.ts`, `src/lib/replicate/generate.ts`, `src/lib/replicate/refine.ts`, `src/lib/openai/images.ts`, `src/lib/openai/image-input.ts`, `tests/openai-images.test.ts`, `src/lib/storage.ts`, plus OpenAI Images Edits API & Replicate model schemas.
- [FEATURES.md](file:///Users/matteo/Desktop/family%20shoot/.planning/research/FEATURES.md) — `src/lib/prompts.ts`, `src/lib/themes.ts`, `src/lib/theme-variations.ts`, `src/components/studio/FaceCropDialog.tsx`, `src/lib/roster-queries.ts`, `src/lib/vibe-reference.ts`, plus Sharp/libvips sRGB color management and Google Gemini/Nano Banana multi-reference prompting docs.
- [ARCHITECTURE.md](file:///Users/matteo/Desktop/family%20shoot/.planning/research/ARCHITECTURE.md) — Full upload→R2→orchestration→prompt→credit-gate→provider/refine code trace across `BulkAddPeopleDialog.tsx`, `upload-client.ts`, `/api/upload/*`, `generate-queries.ts`, `openai/jobs.ts`, `refine-queries.ts`, and `db/schema.ts`.
- [PITFALLS.md](file:///Users/matteo/Desktop/family%20shoot/.planning/research/PITFALLS.md) — Forensic root-cause audit (`P1`–`P9`) with exact line citations and OpenAI `input_fidelity` HTTP 400 verification.

---
*Research completed: 2026-12-10*
*Ready for roadmap: yes*
