# Feature Landscape: Multi-Person Identity Preservation

**Domain:** Multi-person (3+) AI family photography using multimodal reference-conditioned models (OpenAI GPT Image 2 / 2.5 Sunburst & Flare, Google Nano Banana 2 / 3 / Pro, BFL FLUX 3 Image)
**Researched:** 2026-12-10
**Constraint:** Stick strictly to the models already configured in `src/lib/replicate/models.ts` and `src/lib/openai/images.ts` — fix reference handling, cropping, and prompt engineering only.

---

## Executive Diagnosis: What the App Currently Does vs. Best Practice

Auditing `src/lib/prompts.ts`, `src/lib/themes.ts`, `src/lib/theme-variations.ts`, `src/components/studio/FaceCropDialog.tsx`, `src/lib/replicate/generate.ts`, `src/lib/vibe-reference.ts`, `src/lib/storage.ts`, `src/lib/roster-queries.ts`, and `src/lib/openai/images.ts` reveals **seven root causes** behind multi-person likeness degradation in FamilyShoot:

1. **Identity instructions are buried ~250–350 tokens deep.** `buildVariantPrompt()` (`src/lib/replicate/generate.ts:401-418`) prepends ~150 words of `Variant composition mode` + `Shot detail`, then `buildGenerationPrompt()` (`src/lib/prompts.ts:28-53`) puts `assetType`, `Scene`, `Style`, `Camera and framing`, and `Lighting` *before* `Subjects` and `Reference identity map`. Multimodal models weight early tokens most heavily.
2. **Anonymous role labels with zero spatial or feature anchoring.** `getReferenceMap()` (`src/lib/prompts.ts:115-138`) emits only `"reference image 1 is adult 1, reference image 2 is adult 2, reference image 3 is child 1"`. No left-to-right spatial slot assignment, no subject names (unlike `src/lib/vibe-reference.ts:81-84` which includes `subject.name`), and no age/feature anchors (`notes` is explicitly stripped by `stripRosterPersonNotes()` in `src/lib/roster-queries.ts:14-22` and hardcoded to `null` in `addPerson()` at line 73).
3. **Aggressive expression-override boilerplate actively destabilizes facial geometry.** Every non-custom prompt appends `"Do not preserve the exact expression, smile shape, eyebrow tension, mouth shape, selfie emotion, or facial pose from the reference images"` plus raw debug tokens (`expressionFlexibility=high; expressionIntensity=medium`) (`src/lib/replicate/generate.ts:411-415, 858-883`). Telling the model to discard mouth shape and brow structure degrades key identity landmarks.
4. **Regex sanitizer deletes face-readability directives.** `stripCompositionLanguage()` (`src/lib/replicate/generate.ts:469-472`) explicitly strips `"readable faces"`, `"faces readable"`, `"evenly spaced"`, and `"without overlap"` from `theme-variations.ts` prompts.
5. **Theme specs and variations contain face-degrading and roster-leaking directives.** Examples: `"hotspot on faces"`, `"slight motion blur on one subject"`, `"soft focus"`, `"slight red-eye"` (`vintage-polaroid` `src/lib/themes.ts:163-165`, `y2k-disposable` `538-540`), `"sharp slatted shadow pattern across faces"` (`film-noir` `261`), `"sunglasses"` / `"black fedora-inspired hat"` (`src/lib/themes.ts:621, 839`, `src/lib/theme-variations.ts:43, 104, 602`), `"one subject slightly turned away"` (`leibovitz-studio` `src/lib/theme-variations.ts:30`), `"one person slightly cropped by the Polaroid edge"` (`src/lib/theme-variations.ts:23`), and unguarded roster assumptions in `blurb`→`scene` fallbacks (`"one kid reaching"` in `orchard-picking` `themes.ts:467`, `"a retriever at the edge"` in `lake-house` `themes.ts:486`, `"backlighting the couple"` in `themes.ts:3296`, `"one adult... second adult... children"` in `stacked-love` `theme-variations.ts:38`).
6. **Reference cropping allows letterboxing, uncropped multi-face uploads, and P3 color shifts.**
   - `FaceCropDialog.tsx` (`lines 7-11, 161-162`) sets `MIN_ZOOM = 0.82` and fills exposed margins with beige `#fbf8f3`, letting users create letterboxed reference images that waste encoder resolution and leak borders.
   - `"Use crop"` and `"Use full photo"` have identical ghost-button styling (`FaceCropDialog.tsx:350-366`), encouraging uncropped full-body or multi-person uploads with no face-count or face-size guard.
   - `saveReferencePhoto()` (`src/lib/storage.ts:86-107`) runs `sharp(buffer).rotate()` (good: bakes EXIF orientation) and resizes to `<=2048px`, **but never converts wide-gamut Display P3 (iPhone default) to sRGB** (`.toColorspace("srgb")`), causing skin-tone shifts when downstream model decoders assume sRGB.
7. **Image-index desync and single-photo cap.**
   - `getReferenceMap()` (`src/lib/prompts.ts:124-132`) assumes 1 image per subject (`index + 1`), ignoring `locationReferencePath` appended by `buildReferenceUrls()` (`src/lib/replicate/generate.ts:307-321`) and breaking if a subject ever supplies >1 reference photo.
   - `addPhotoToPerson()` (`src/lib/roster-queries.ts:147-179`) deletes prior photos on upload, enforcing 1 photo/person even though the DB schema and `Subject.referencePaths` support multiple.
   - `vibe-reference` (`src/lib/vibe-reference.ts:147`) puts the demo image (containing *strangers' faces*) in slot `image 1`, which receives disproportionate facial/structural attention in OpenAI and Gemini models.
   - Direct OpenAI calls (`src/lib/openai/images.ts`, `src/lib/openai/image-input.ts`) omit `input_fidelity: "high"` on supported models (`gpt-image-2.5-sunburst`).

---

## Table Stakes

Features users expect for recognizable 3+ person family likeness. Missing = faces blend, drift, or look like strangers.

### A. Reference Photo Preparation

| Feature | Why Expected | Complexity | Repo Status & Evidence | Confidence |
|---------|--------------|------------|------------------------|------------|
| **Face-and-shoulders crop (4:5 or 1:1) with no letterboxing** | Tight head-only crops lose neck/jaw/shoulder proportions and age cues; full-body shots shrink faces below encoder detail thresholds. Letterbox padding wastes tokens and bleeds into outputs. | Low | **Partial / Broken.** `FaceCropDialog.tsx:7-11,161-162` outputs `1024×1280` (4:5) which is ideal, but `MIN_ZOOM = 0.82` allows `#fbf8f3` letterbox bars, and `Use crop` vs `Use full photo` (`lines 350-366`) have equal visual weight. Fix: enforce `MIN_ZOOM = 1.0` (cover-fit only), make `Use crop` the primary CTA, and add a head-and-shoulders guide overlay (replacing generic 3×3 grid at `lines 276-280`). | HIGH |
| **EXIF orientation baking + sRGB color normalization** | Smartphone photos (iPhone HEIC/JPEG) carry EXIF rotation and Display P3 ICC profiles. If rotation isn't baked or P3 isn't matrix-converted to sRGB, model vision encoders misread orientation or shift skin tones orange/washed-out. | Low | **Partial.** `src/lib/storage.ts:90-102` calls `.rotate()` (good) and resizes to `2048px`, but omits `.toColorspace("srgb")` before JPEG encode and strips/rewrites metadata inconsistently vs browser `<canvas>` crop path. Fix: normalize every reference through `pipelineColorspace("rgb16").toColorspace("srgb")` and standard sRGB JPEG (q=90–92) at `1024–1536px` long edge. | HIGH |
| **Single-face isolation per reference slot** | Passing a group photo into one subject's slot causes the model to pick the wrong face or merge faces across slots. | Low–Med | **Missing.** `FaceCropDialog.tsx` and `AddPersonDialog.tsx` accept any uncropped photo with zero guidance/check that only one face is in frame. Minimum viable: crop-first UX with clear "frame only this person's face and shoulders" guide + optional lightweight client/server check or warning when image is wide/uncropped. | HIGH |
| **Individual image inputs (not contact sheets) for native multi-ref models** | All configured models (`nano-banana-2/3/pro`, `gpt-image-2/2.5`, `flux-3-image`) accept native arrays of up to 10+ individual images (`image_input`, `input_images`, `image[]`, `images`). Individual slots preserve full per-face encoder resolution and prevent cross-grid feature bleeding. | Low | **Present.** `buildReferenceUrls()` (`src/lib/replicate/generate.ts:307-321`) and `generateOpenAIImage()` (`src/lib/openai/images.ts:34-48`) already pass individual images. Keep individual slots as the primary transport; see Differentiators for labeled composite fallback if >model limit. | HIGH |
| **Consistent, sufficient reference resolution (≥768px, ≤1536px)** | Blurry or tiny faces (<256px face height) force models to hallucinate facial details; oversized >2048px files waste upload/API bandwidth and OpenAI input tokens without improving encoder fidelity. | Low | **Partial.** Cropped images are `1024×1280` (`FaceCropDialog.tsx:7-8`, great), while uncropped uploads cap at `2048px` (`storage.ts:93-96`) with no minimum-resolution warning for tiny thumbnails. Add minimum-dimension validation/warning (e.g., warn if <512px short edge). | HIGH |

### B. Multi-Subject Prompt Engineering & Identity Binding

| Feature | Why Expected | Complexity | Repo Status & Evidence | Confidence |
|---------|--------------|------------|------------------------|------------|
| **Identity-first prompt ordering ("Visual Contract" at top)** | Multimodal transformers weight early prompt tokens highest. Locking subject count, image-index mapping, and facial preservation *before* scene/style/camera prose dramatically reduces identity drift. | Low | **Missing / Inverted.** `buildVariantPrompt()` (`src/lib/replicate/generate.ts:401-418`) and `buildGenerationPrompt()` (`src/lib/prompts.ts:28-53`) bury `Subjects` and `Reference identity map` below ~250–350 tokens of composition, scene, style, camera, and lighting. Fix: move Identity Lock + Reference Index Map to the very top of the composed prompt. | HIGH |
| **Exact, dynamic image-index-to-subject anchoring** | Every input image (subject refs + optional location/demo ref) must be explicitly mapped by 1-based index to a distinct named/labeled person or role so the model never guesses which image is whom. | Low | **Broken for multi-ref & location refs.** `getReferenceMap()` (`src/lib/prompts.ts:115-138`) maps `index + 1` per subject, ignoring `locationReferencePath` appended in `generate.ts:317-319` and breaking if a subject has >1 photo. Fix: build the index map from the exact ordered `imageUrls`/`imageKeys` array, explicitly naming every slot (including `"reference image N is the location/setting reference only — ignore any people in it"`). | HIGH |
| **Explicit spatial left-to-right placement for 3+ subjects** | Without spatial slot binding, 3+ person generations suffer from face swapping, feature averaging ("family cloning"), and dropped subjects. Assigning each reference index to a concrete position ("From left to right: ...") anchors attention per region. | Low–Med | **Missing.** Neither `src/lib/prompts.ts` nor `src/lib/replicate/generate.ts` assigns spatial positions per subject. Fix: deterministically assign a natural spatial arrangement (e.g., left-to-right or back/front for 4+ with children in front/center) tied directly to each `reference image N`. | HIGH |
| **Explicit anti-blending & non-duplication instructions** | Models naturally average facial traits across multiple adults or children in the same group. Direct positive + boundary language ("keep each person's face strictly distinct from the other subjects; never average, blend, or swap features between reference images") curbs cross-contamination. | Low | **Partial.** `prompts.ts:136` says `"Do not merge, duplicate, replace, or rename subjects"`, but is buried mid-prompt and lacks explicit cross-subject face-blending prevention ("do not blend facial features between subjects"). | HIGH |
| **Strict separation of Identity Lock from Theme / Wardrobe / Setting** | Theme specs that mix wardrobe, lighting degradation, or implied casts into the same block as subject instructions cause the model to override user likeness with theme stereotypes (e.g., "glamorous model", "grandmother", "couple"). | Med | **Partial / Leaky.** `themes.ts` has a convention comment (`lines 9-29`), but dozens of themes violate it via `blurb` fallback into `scene` (`prompts.ts:22`) and hardcoded demographic/wardrobe cues (`themes.ts:151, 467, 486, 621, 2553, 3296`; `theme-variations.ts:38, 41, 851`). Fix: audit & sanitize all theme `blurb`/`scene`/`style`/`camera` and `theme-variations.ts` entries, and never fall back to `theme.blurb` as raw prompt `Scene` when `blurb` contains narrative flavor/roster leaks. | HIGH |
| **Eliminate face-degrading directives in themes & variations** | Directives like `"motion blur on one subject"`, `"soft focus"`, `"hotspot on faces"`, `"slatted shadow pattern across faces"`, `"red-eye"`, `"sunglasses"`, `"turned away"`, `"cropped by edge"` directly destroy likeness even when references are perfect. | Med | **Present (harmful).** Found across `vintage-polaroid`, `y2k-disposable`, `film-noir`, `leibovitz-studio`, `pop-icon-stage-portrait`, `summer-color-pop-studio`, `slim-aarons`, `halloween` (`themes.ts:163-165, 261, 538-540, 621, 839, 2553`; `theme-variations.ts:23-26, 30, 43, 104, 602`). Fix: replace with face-safe stylistic equivalents (e.g., keep grain/color/border/shadows on background & wardrobe, keep faces crisp, unobstructed, and evenly readable). | HIGH |
| **Gentle expression adaptation (remove destructive expression override)** | Over-instructing the model to discard mouth shape, smile shape, and eyebrow tension mutates facial structure; conversely, copying stiff passport stares looks pasted. | Low | **Harmful as written.** `src/lib/replicate/generate.ts:411-415` tells the model `"Do not preserve the exact expression, smile shape, eyebrow tension, mouth shape..."` and injects raw `expressionFlexibility=high; expressionIntensity=medium` strings (`line 859`). Fix: replace with concise natural language: `"Adapt expressions naturally to the scene while preserving each person's exact eye shape, brow structure, nose, jawline, and natural smile geometry."` | HIGH |
| **Remove conflicting camera/crop duplication & broken regex stripping** | Repeating contradictory framing rules (`spec.camera` says `"waist-up"`, `Variant composition mode` says `"environmental wide"`) and stripping `"readable faces"` / `"without overlap"` confuses model attention. | Low | **Broken.** `stripCompositionLanguage()` (`src/lib/replicate/generate.ts:450-480`) deletes `"readable faces"` and `"without overlap"`, while `prompts.ts:32` still injects hardcoded crop language from `spec.camera`. Fix: stop stripping face-readability rules; strip/separate crop-only clauses cleanly from `spec.camera` so there is one authoritative framing block. | HIGH |

---

## Differentiators

Features that push likeness from "acceptable" to "indistinguishable from a real family shoot" — high leverage within the existing OpenAI + Replicate stack.

| Feature | Value Proposition | Complexity | Implementation Notes (Existing Stack Only) | Confidence |
|---------|-------------------|------------|--------------------------------------------|------------|
| **2–3 multi-angle references per person (within model image caps)** | A single front-facing selfie causes 3/4-angle poses to drift because the model must hallucinate profile/jaw/hair depth. Adding 1 optional second angle (e.g., 3/4 view or smiling shot) measurably stabilizes likeness across all 4 variants — especially for 1–4 person shoots (within FLUX 3's 10-image cap and OpenAI's 10-image cap in `image-input.ts:13`). | Med | `schema.photos` and `Subject.referencePaths: string[]` already support multiple photos! Only `addPhotoToPerson()` (`src/lib/roster-queries.ts:147-179`) and `listRoster()` (`lines 40-50`) artificially collapse it to 1. Group indices in prompt: `"Person A (reference images 1 and 2)"`. Respect model cap: e.g. `Math.floor(maxRefs / subjectCount)` up to 2–3 per person. | HIGH |
| **Structured age & distinctive-feature anchors per subject** | Telling the model `"child 1 (age 4, curly dark hair)"` or `"adult 2 (wearing thin round glasses, short beard)"` prevents age-averaging (making a 3-year-old look 8, or aging/de-aging parents) and prevents glasses/hair/facial-hair from jumping between family members. | Low–Med | `schema.people.notes` already exists in the DB and `Subject.notes` exists in `src/lib/providers/types.ts:9`, but is stripped in `roster-queries.ts:14-22`. Expose a lightweight optional **Age / Age Band** (e.g., toddler, young child, teen, adult, senior — or exact age for children) and optional short **Distinctive Feature** note (glasses, beard, hair) and inject into the Identity Lock block. | HIGH |
| **Model-aware `input_fidelity: "high"` & parameter tuning** | OpenAI's `input_fidelity="high"` allocates extra vision tokens to preserve fine facial geometry on supported models (`gpt-image-2.5-sunburst`). Passing it selectively where supported (and keeping `size` matched to native aspect ratio) directly improves multi-face accuracy. | Low | Add optional `input_fidelity: "high"` to `src/lib/openai/images.ts` (`form.set("input_fidelity", "high")`) for models that support it (`gpt-image-2.5-sunburst`; verify `gpt-image-2.5-flare` and Replicate wrapper schemas in phase planning before enabling globally). Account for higher input token cost. | HIGH |
| **Per-model prompt dialect adaptation** | OpenAI GPT Image responds best to concise, structured Preservation-vs-Modification contracts; Google Nano Banana Pro/2/3 responds best to natural prose "visual contracts" with explicit spatial left-to-right scene descriptions; FLUX 3 Image responds best to direct, non-redundant image-index-to-region phrasing without negative-prompt bloat. | Med | Today, `buildGenerationPrompt()` + `buildVariantPrompt()` sends the exact same ~450-word boilerplate prompt to all 10 models in `MODEL_CATALOG`. A thin per-provider formatter (GPT Image vs Nano Banana vs FLUX) keeping a shared structured IR (`IdentityLock`, `SpatialPlan`, `SceneSpec`, `StyleSpec`) eliminates redundant boilerplate and improves adherence per model. | MEDIUM |
| **Reference photo quality pre-flight check (client-side)** | Catching blurry, tiny, dark, backlit, or multi-face photos *before* generation prevents wasted credits and bad first impressions. | Med | On upload / in `FaceCropDialog.tsx`: check natural pixel dimensions (warn if face crop area < 400px), extreme aspect ratio, and optionally run browser `FaceDetector` API (progressive enhancement where supported) or simple aspect/zoom heuristics to auto-center the crop on the face and warn if >1 face is detected. | MEDIUM |
| **De-conflicting `vibe-reference` demo slot ordering** | In `src/lib/vibe-reference.ts:147`, `imageKeys: [demo.key, ...selfieKeys]` places stranger faces in `image 1`. Moving subject selfies first (`[...selfieKeys, demo.key]`) or explicitly warning `"ignore the faces and identities of all people in the style reference image (image N); copy only its lighting, color grade, and set"` stops stranger-face bleed. | Low | Direct edit in `src/lib/vibe-reference.ts:72-104, 147`. Note: OpenAI's `images/edits` gives highest structural weight to `image[0]`, so placing a subject or neutral layout first (and explicitly quarantining the demo image as style-only) is high leverage for `vibe-reference` mode. | HIGH |
| **Labeled identity contact sheet ONLY as overflow fallback (>model slot cap)** | If a user selects 6–8 subjects with 2 photos each (exceeding the 10-image cap of FLUX 3 / OpenAI `image-input.ts:13`), stitching per-person multi-angle pairs into one clean `1:1` side-by-side strip per person (or a clearly bordered, labeled grid only when total images > cap) preserves multi-angle info without hitting API limits. | Med | Keep individual image slots as default for `totalImages <= modelLimit`. Only composite when overflow occurs, using clean white dividers and high-contrast top labels (`sharp` SVG overlay) so OCR-capable models (GPT Image / Nano Banana Pro) can parse them. | MEDIUM |

---

## Anti-Features

Features and techniques to explicitly **NOT** build for this milestone.

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| **Replacing individual image inputs with a single contact sheet for all shoots** | Compressing 3–6 people into one composite grid shrinks each face's pixel budget and induces cross-grid feature blending, especially on FLUX and smaller Nano Banana tiers. All configured models natively support up to 10+ individual image inputs. | Send individual face-and-shoulders crops in separate image slots by default, with explicit 1-based index + spatial binding in the prompt. |
| **Tight head-only / passport-style crops** | Cropping tightly to just the head removes hair silhouette, neck length, shoulder width, and age-proportion cues, causing "floating head" paste-ons and wrong body/age scaling (already noted in `ReferencePhotoGuide.tsx:32-41`). | Enforce a 4:5 head-and-shoulders crop (`1024×1280`, `MIN_ZOOM >= 1.0`, no letterbox padding) with a silhouette guide overlay. |
| **Beautification or "enhance faces" prompt language** | Adjectives like `"flawless skin"`, `"magazine retouch"`, `"enhance faces"`, `"make them look polished"` (currently present in `runway-editor-in-chief` `themes.ts:715` and `theme-variations.ts:67`) cause models to smooth away freckles, wrinkles, asymmetry, and ethnic/age traits — destroying likeness. | Use `"honest natural skin texture, preserve exact facial features, natural age cues, and imperfections"`. |
| **Long negative-prompt lists & redundant safety boilerplate** | Repeating `"no logos, no text, no watermark, no celebrity likeness, no masks..."` 3–4 times per prompt dilutes token attention on identity and can trigger pink-elephant effects (mentioning `"masks"` or `"celebrity"` primes those concepts). | Consolidate into a single concise trailing constraint line (`"No text, logos, watermarks, or extra people."`). |
| **Adding new external face-swap / LoRA / InstantID / PuLID models** | Explicitly out of scope per milestone constraint (stick to already-configured Replicate / OpenAI models). Also, post-hoc face-swappers (e.g., InsightFace/ReActor) degrade children's faces, break lighting integration, and fail on stylized/card themes. | Maximize native multimodal identity preservation via clean sRGB head-and-shoulders crops, identity-first spatial prompts, and `input_fidelity` tuning on existing models. |
| **Multi-turn sequential person-by-person compositing as default path** | Running 4–6 sequential API turns per variant multiplies cost and latency 4–6×, and OpenAI warns that chaining high-fidelity edits compounds grain/clarity artifacts. | Optimize single-pass multi-reference generation first; keep existing `RefineStage.tsx` for user-driven single-turn touch-ups if a specific face drifts. |
| **Forcing identical expressions from source selfies** | Telling the model to copy exact selfie smiles produces stiff, pasted-in-looking collages when the scene is candid or active. | Allow natural scene-appropriate expressions while explicitly locking underlying facial bone structure, eye/brow geometry, and natural smile character. |

---

## Feature Dependencies

```
[sRGB + EXIF Normalization (storage.ts)]
        │
        ▼
[Cover-Fit Head-and-Shoulders Crop UX (FaceCropDialog.tsx)]
  (MIN_ZOOM=1.0, no #fbf8f3 bars, primary CTA, silhouette guide)
        │
        ▼
[Dynamic Image-Index Registry (prompt builder ↔ imageUrls/imageKeys)]
        │
        ├──► [Identity-First Prompt Architecture (prompts.ts + generate.ts)]
        │       ├──► [Spatial Left-to-Right Subject Binding (3+ people)]
        │       ├──► [Gentle Expression Adaptation (replace destructive override)]
        │       └──► [Remove stripCompositionLanguage face-rule deletion]
        │
        ├──► [Theme & Variation Sanitization (themes.ts + theme-variations.ts)]
        │       (remove face-degrading optics/occlusion + roster leaks + retouch cues)
        │
        └──► [Optional Differentiators]
                ├──► [Subject Age / Feature Anchors (roster-queries.ts + dialogs)]
                ├──► [2–3 Multi-Angle Refs per Person (unlock addPhotoToPerson)]
                ├──► [vibe-reference Slot Reordering (vibe-reference.ts)]
                └──► [OpenAI input_fidelity="high" & Per-Model Prompt Formatting]
```

---

## MVP Recommendation (v1 Identity & Likeness Quality Fix)

Prioritize high-impact, low-risk fixes that directly eliminate the 7 root causes found in this codebase:

1. **Reference Prep & Cropping Hardening (Table Stakes)**
   - `src/components/studio/FaceCropDialog.tsx`: Raise `MIN_ZOOM` from `0.82` to `1.0` (eliminating `#fbf8f3` letterbox padding), promote `"Use crop"` to primary CTA over `"Use full photo"`, replace generic 3×3 grid with a head-and-shoulders framing overlay, and warn on low-resolution crops (<512px source region).
   - `src/lib/storage.ts`: Add `.pipelineColorspace("rgb16").toColorspace("srgb")` before JPEG encode in `saveReferencePhoto()` (and `saveLocationReference()`) so iPhone Display P3 photos never shift skin tones; normalize target max edge to `1536px` at quality `90`.

2. **Identity-First, Spatially Bound Prompt Architecture (Table Stakes)**
   - `src/lib/prompts.ts` + `src/lib/replicate/generate.ts`:
     - Move `Subjects` + `Reference identity map` + `Spatial arrangement` to the **top** of every composed prompt (before scene, style, camera, and variant composition).
     - Build the image-index map dynamically from the exact ordered reference array (handling `locationReferencePath` and future multi-ref per person without index drift).
     - Include `subject.name` (or clear stable handle), role, and deterministic left-to-right (or front/back for 4+) spatial placement for 3+ subjects, plus explicit anti-blending language.
     - Replace the destructive `Expression override:` block (`generate.ts:411-415`) and strip raw `expressionFlexibility=...` debug strings (`generate.ts:859`).
     - Fix `stripCompositionLanguage()` (`generate.ts:469-472`) so it never deletes `"readable faces"` or `"without overlap"`, and resolve camera/crop duplication between `spec.camera` and `Variant composition mode`.

3. **Theme & Variation Prompt Audit/Sanitization (Table Stakes)**
   - `src/lib/themes.ts` + `src/lib/theme-variations.ts`:
     - Eliminate face-degrading directives (`motion blur on one subject`, `soft focus`, `hotspot on faces`, `slatted shadow pattern across faces`, `red-eye`, `sunglasses`, `turned away`, `cropped by edge`, `magazine retouch`).
     - Remove roster/demographic leaks in `blurb`→`scene` fallbacks (`one kid`, `a retriever`, `grandmother's attic`, `the couple`, `second adult`, `parents`).
     - Consolidate duplicated safety negative lists into one concise trailing constraint.

4. **High-Leverage v1 Differentiators (Low Complexity)**
   - **Subject age / feature anchor field**: Re-enable `notes` (or structured `ageBand` / optional short visual anchor) in `roster-queries.ts` and `AddPersonDialog`/`EditPersonDialog`, and inject into the Identity Lock block.
   - **`vibe-reference` slot & quarantine fix**: Update `src/lib/vibe-reference.ts` so the style demo image is explicitly quarantined as style/lighting-only (and evaluate placing subject selfies before the demo image).
   - **OpenAI `input_fidelity: "high"`**: Wire `input_fidelity: "high"` on supported OpenAI models (`gpt-image-2.5-sunburst`) after verifying exact API schema and token budget.

5. **Defer to v1.1 / Follow-up**
   - **Multi-angle 2–3 photos per person** (`addPhotoToPerson` UI + multi-photo roster management): Schema already supports it, and the dynamic index registry in MVP #2 should be built ready for it, but UX changes across `AddPersonDialog`, `EditPersonDialog`, `BulkAddPeopleDialog`, and `PersonCard` are best shipped cleanly after single-ref likeness is verified.
   - **Labeled overflow contact sheets** (>10 total refs): Only needed once multi-photo-per-person is enabled.
   - **Client-side ML face detection**: Nice-to-have progressive enhancement; deterministic crop-first UX + resolution check solves 90% of bad uploads without adding heavy client bundles.

---

## Sources

### Codebase Evidence (HIGH confidence — directly inspected)
- `src/lib/prompts.ts` — `buildGenerationPrompt()`, `getReferenceMap()`, `buildHardConstraints()`, `buildRosterDirective()`
- `src/lib/replicate/generate.ts` — `createSinglePrediction()`, `buildReferenceUrls()`, `buildVariantPrompt()`, `stripCompositionLanguage()`, `getExpressionDirection()`
- `src/lib/replicate/models.ts` — `MODELS`, `MODEL_CATALOG` (configured Replicate & OpenAI models)
- `src/lib/vibe-reference.ts` — `buildReferencePrompt()`, `buildReferenceOutputInputs()`
- `src/lib/themes.ts` & `src/lib/theme-variations.ts` — theme `PromptSpec` definitions, `blurb` fallbacks, variation prompts
- `src/components/studio/FaceCropDialog.tsx` & `src/components/studio/ReferencePhotoGuide.tsx` — client cropper (`1024×1280`, `MIN_ZOOM = 0.82`, `#fbf8f3` fill, button hierarchy)
- `src/lib/storage.ts` — `saveReferencePhoto()` (`sharp` `.rotate()`, resize `2048px`, missing sRGB conversion)
- `src/lib/roster-queries.ts` — `stripRosterPersonNotes()`, `addPhotoToPerson()` (1-photo cap)
- `src/lib/openai/images.ts` & `src/lib/openai/image-input.ts` — direct OpenAI `/v1/images/edits` multipart upload, `OpenAIImageInput` schema

### External Domain & Vendor References
- OpenAI Images API & Responses API documentation (`images.edit`, `input_fidelity="high"`, multi-image first-slot weighting, preservation-vs-modification prompting) — HIGH confidence
- Google Gemini / Nano Banana Pro image generation documentation (multi-image reference fusion, "visual contract" prompting, explicit spatial left-to-right anchoring) — HIGH confidence
- Sharp / libvips color management documentation (`toColorspace("srgb")`, `pipelineColorspace("rgb16")`, Display P3 wide-gamut skin-tone shift prevention) — HIGH confidence
- Multi-reference FLUX & multimodal identity-preservation community practices (anti-blending, individual slots vs contact sheets, avoiding beautification/occlusion directives) — MEDIUM-HIGH confidence
