# Domain Pitfalls: Multi-Person Facial Likeness & Identity Drift (Forensic Audit)

**Project:** FamilyShoot — Identity & Likeness Quality Fix  
**Researched:** 2026-12-10  
**Scope:** Forensic code audit of the existing generation, reference handling, cropping, and prompt engineering pipeline (constrained to currently configured Replicate & OpenAI models).  
**Overall Confidence:** HIGH (directly verified from production source code and API specifications)

---

## Executive Priority Ranking (3+ Person Likeness Impact)

Ranked by combined **likelihood × impact** on multi-person (3+) face blending, identity drift, and the 60% thumbs-down rate:

| Rank | Root Cause | Impact on 3+ Likeness | Likelihood | Primary Files |
|------|-----------|----------------------|-----------|---------------|
| **P1** | Prompt token dilution + explicit **Expression Override** sabotaging facial geometry preservation | **Critical** | **100% of `current-prompt` shoots** | `src/lib/replicate/generate.ts:368-419, 858-883`, `src/lib/prompts.ts:11-54` |
| **P2** | Generic, nameless, un-anchored `Reference identity map` (`adult 1`, `adult 2`, `child 1`) + unmapped `locationReferencePath` | **Critical** | **100% of 3+ shoots** | `src/lib/prompts.ts:115-138`, `src/lib/replicate/generate.ts:307-321` |
| **P3** | Model quality/resolution throttling (`quality: "medium"` hardcoded on OpenAI & GPT-Image-2; `1K` resolution on Nano Banana / FLUX 3) | **Critical** | **High (all default/direct shoots)** | `src/lib/openai/image-input.ts:8`, `src/lib/generate-queries.ts:429`, `src/lib/replicate/generate.ts:244-273` |
| **P4** | Subject-count-blind framing & `2:3` vertical crowding shrinking faces to <60px in 3+ person shots | **High** | **High (3–8 subjects)** | `src/lib/replicate/generate.ts:530-750`, `src/lib/themes.ts` |
| **P5** | `vibe-reference` mode puts a **stranger-filled demo photo as Image 1** (primary anchor) + zero slot variation | **Critical** (when active) | **100% of `vibe-reference` shoots** | `src/lib/vibe-reference.ts:72-151` |
| **P6** | Reference upload/crop flaws: single photo per person, `MIN_ZOOM = 0.82` beige letterbox bars, unguarded "Use full photo" (group shots), double-JPEG compression, canvas upscaling | **High** | **High (user-dependent)** | `src/components/studio/FaceCropDialog.tsx:7-186, 350-366`, `src/lib/storage.ts:86-107`, `src/lib/roster-queries.ts:147-179` |
| **P7** | `stripCompositionLanguage()` regex silently deletes `"readable faces"`, `"without overlap"`, and `"evenly spaced"` | **Moderate–High** | **100% of `current-prompt` shoots** | `src/lib/replicate/generate.ts:450-480` |
| **P8** | Theme & variation prose explicitly requests face-destroying artifacts (motion blur, slatted face shadows, side profiles, sunglasses, soft focus, edge cropping) | **Moderate–High** | **Theme-dependent (~30% of catalog)** | `src/lib/themes.ts`, `src/lib/theme-variations.ts` |
| **P9** | Kids/babies/pets identity gaps (no child age/height cues, generic `"pet 1"` naming, unchecked `supportsPets`) + latent multi-photo index mismatch + legacy `refine.ts` dropping all references | **Moderate** | **High for families with babies/pets** | `src/lib/prompts.ts:115-213`, `src/lib/generate-queries.ts:1277-1290`, `src/lib/replicate/refine.ts:14-24` |

---

## Critical Pitfalls (Direct Causes of Face Blending & Identity Drift)

### P1. Prompt Token Budget Drowned by Composition Boilerplate & Active Expression/Identity Suppression

**Severity:** Critical (Affects 100% of `current-prompt` shoots — the app default per `src/lib/generation-method.ts:3`)  
**Files:**
- `src/lib/replicate/generate.ts:368-419`, `752-764`, `858-883`
- `src/lib/prompts.ts:11-54`

**What goes wrong:**
In the default `current-prompt` pipeline, `buildVariantPrompt()` (`src/lib/replicate/generate.ts:401-418`) wraps `buildGenerationPrompt()` (`src/lib/prompts.ts:28-53`) into a 500–700+ word prompt where:
1. **Top (~200 words):** A dense 9-line `Variant composition mode:` block (`Crop:`, `Focus priority:`, `Faces:`, `Environment:`, `Pose and limbs:`, `Spacing:`, `Lens feel:`, `Lighting discipline:`, `Scene pressure:`) plus `Shot detail:` occupies the highest-attention opening tokens *before* any subject or reference image is ever mentioned.
2. **Middle:** `buildGenerationPrompt()` again puts `assetType`, `Scene:`, `Style:`, `Camera and framing:`, and `Lighting:` *before* `Subjects:` (`src/lib/prompts.ts:34`) and `Reference identity map:` (`src/lib/prompts.ts:36`). The identity map is buried in the lowest-attention middle of the prompt.
3. **Competing camera/crop instructions:** `buildGenerationPrompt()` emits `Camera and framing: ${spec.camera}` (e.g., `"Hasselblad medium format with an 80mm f/2.8 lens, medium-wide eye-level framing, subjects slightly off-center left"`) while `buildVariantPrompt()` prepends `"Use this composition mode as the source of truth for crop, camera distance, subject scale, lens feel..."` (`generate.ts:404`). The model receives two conflicting framing/lens specs in every single prompt.
4. **Bottom (highest recency-bias position) — Explicit Anti-Preservation Directive:**

```ts
// src/lib/replicate/generate.ts:411-415
"Expression override:",
"Identity preservation applies only to facial structure, age cues, skin tone, hair, and recognizable facial features.",
"Do not preserve the exact expression, smile shape, eyebrow tension, mouth shape, selfie emotion, or facial pose from the reference images.",
"",
`Scene-driven expressions: ${expressionDirection}`,
```

And `getExpressionDirection()` (`src/lib/replicate/generate.ts:858-883`) injects raw internal key-value metadata into the image prompt and repeats the anti-copying instruction:

```ts
// src/lib/replicate/generate.ts:859-862
const metadata = `expressionFlexibility=${mode.expressionFlexibility}; expressionIntensity=${mode.expressionIntensity}.`;
return `${metadata} Expressions should emotionally match the cinematic scene, mood, lighting, and atmosphere rather than copying the expressions from the source photos. ...`;
```

**Why it destroys 3+ person likeness:**
- Image-generation models (both GPT Image 2/2.5 and Nano Banana) heavily weight the **beginning** and **end** of the prompt. Putting composition/camera prose at the top and `"Do not preserve the exact expression, smile shape, eyebrow tension, mouth shape..."` at the very end actively instructs the diffusion/autoregressive decoder to **alter the mouth, eye-crinkle, and brow geometry** of every face.
- Human facial recognition relies heavily on mouth shape, brow set, and smile geometry — especially for children and toddlers whose bone structure is still soft. Forcing expression rewrites on 3–6 faces simultaneously causes them to converge toward generic "AI stock faces."
- Injecting `expressionFlexibility=high; expressionIntensity=medium.` wastes tokens and acts as prompt noise.

**Prevention:**
- Front-load **Subject Roster & Image-to-Person Identity Mapping** at the very top of the prompt (first 1–2 paragraphs).
- Remove the `Expression override:` anti-preservation block and `expressionFlexibility=...` debug metadata. Replace with a brief, positive instruction: *"Preserve each person's exact likeness, facial proportions, eye/nose/mouth geometry, hair, and age; allow natural, relaxed expressions that fit the scene."*
- Deduplicate camera/crop instructions so `spec.camera` and `Variant composition mode` never contradict each other. Cut total prompt length by 50–60% so identity tokens dominate the attention budget.

---

### P2. Nameless, Un-Anchored `Reference identity map` & Unmapped `locationReferencePath`

**Severity:** Critical (Primary driver of 3+ person face blending & identity swapping)  
**Files:**
- `src/lib/prompts.ts:115-138`
- `src/lib/replicate/generate.ts:307-321`
- `src/lib/generate-queries.ts:434-437`

**What goes wrong:**
`getReferenceMap()` (`src/lib/prompts.ts:115-138`) strips subject names and outputs generic role counters:

```ts
// src/lib/prompts.ts:124-137
const mappedSubjects = subjects.map((subject, index) => {
  roleCounts[subject.role] += 1;
  const label =
    subject.role === "pet"
      ? `${petLabel(subject)} ${roleCounts.pet}`
      : `${subject.role} ${roleCounts[subject.role]}`;

  return `reference image ${index + 1} is ${label}`;
});

return [
  `Reference identity map: ${mappedSubjects.join(", ")}.`,
  "Each reference image represents one distinct subject. Preserve facial structure, age cues, skin tone, hair, and recognizable facial features only. Do not merge, duplicate, replace, or rename subjects.",
].join(" ");
```

For a family of 4 (2 adults, 2 children), the model sees only:
> `Reference identity map: reference image 1 is adult 1, reference image 2 is adult 2, reference image 3 is child 1, reference image 4 is child 2.`

**Three distinct failure modes caused by this code:**
1. **Cross-subject feature blending in 3+ groups:** When multiple subjects share the same generic label (`adult 1` / `adult 2`, `child 1` / `child 2`) with no spatial anchor (e.g., left-to-right placement) and no distinct identity handle, multi-image attention heads have no clean binding between `image[k]` and a specific body in the output. Features bleed across same-role subjects (e.g., parents' faces averaging together, or siblings becoming clones).
2. **`locationReferencePath` is passed in the image array but NEVER mapped in the prompt:**
   - In `buildReferenceUrls()` (`src/lib/replicate/generate.ts:317-319`) and `directInputs` (`src/lib/generate-queries.ts:436`), `locationReferencePath` is appended as the final image (`image N+1`).
   - `buildGenerationPrompt()` (`src/lib/prompts.ts:11-16`) does not even accept `locationReferencePath` as a parameter!
   - Yet `getReferenceMap()` asserts: `"Each reference image represents one distinct subject."` (`src/lib/prompts.ts:136`). The model is literally told the location/mood photo is another person, causing ghost faces or mis-indexed identities whenever a location reference is attached.
3. **Latent indexing bug if multiple photos per person are enabled:**
   - `getReferenceMap()` indexes by `subjects.map((_, index) => reference image ${index + 1})`, assuming `1 subject === 1 image`.
   - Meanwhile `buildReferenceUrls()` (`replicate/generate.ts:312-316`) and `directInputs` (`generate-queries.ts:435`) flatten `subject.referencePaths`. Today `loadRosterAsSubjects()` (`generate-queries.ts:1277-1290`) forces 1 photo per person, masking the bug — but adding multi-photo references without updating `getReferenceMap` to emit ranges (`images 1–2 are ...`) will immediately mis-map every person after subject 1.

**Prevention:**
- Index references by exact image slot (supporting ranges if multiple photos per person are added) and include **explicit spatial placement cues** for 3+ person shoots (e.g., *"From left to right: Image 1 (adult — [name/descriptor]), Image 2 (child — ...), Image 3 (adult — ...)"*) so the model has a concrete spatial slot per reference image.
- Explicitly map `locationReferencePath` when present: *"Reference image N+1 is the background location/environment reference only — do not take any people or faces from it."*

---

### P3. Model Quality & Resolution Throttling Starves Multi-Person Faces of Pixels

**Severity:** Critical (Compounds linearly with subject count: 3+ faces share the same canvas)  
**Files:**
- `src/lib/openai/image-input.ts:5-14`
- `src/lib/generate-queries.ts:426-439`
- `src/lib/replicate/generate.ts:238-274`
- `src/lib/replicate/models.ts:71-172`
- `src/lib/admin-queries.ts:23-34`

**What goes wrong:**
1. **Direct OpenAI shoots are hard-locked to `quality: "medium"`:**
   ```ts
   // src/lib/openai/image-input.ts:7-9
   model: z.enum(["gpt-image-2.5-sunburst", "gpt-image-2.5-flare"]),
   quality: z.literal("medium"),
   size: z.enum(["1024x1024", "1536x1024", "1024x1536"]),
   ```
   ```ts
   // src/lib/generate-queries.ts:428-432
   model: directModel,
   quality: "medium",
   size: OPENAI_IMAGE_SIZES[theme.aspectRatio],
   ```
   The Zod schema literally rejects `"high"`. At `quality: "medium"`, OpenAI's image models allocate lower compute/token fidelity, which is tolerable for a single close-up face (~400px) but visibly degrades small multi-person faces (~100–180px in a 3–6 person group).
2. **Default Replicate fallback is `gpt-image-2` at `quality: "medium"` (`src/lib/admin-queries.ts:33`, `src/lib/replicate/models.ts:152-161`)** with `output_format: "jpeg"` (`src/lib/replicate/generate.ts:270-272`).
3. **Nano Banana 2/3 & FLUX 3 are locked to `1K` resolution (`src/lib/replicate/generate.ts:244, 253-254`):**
   ```ts
   // src/lib/replicate/generate.ts:253-254
   resolution:
     args.modelId === "nano-banana-3" ? "1K" : (args.providerSettings?.resolution ?? "1K"),
   ```
   At `1K` (~1024px long edge), a 4-to-6 person environmental or full-body shot (`35–55%` height) gives each face only **40–70 pixels** of height — below the Nyquist threshold needed for recognizable eyes, noses, and likeness. Only `nano-banana-pro` defaults to `"2K"` (`line 262`).
4. **Important API constraint on `input_fidelity` (verified against OpenAI docs):**
   - Do **NOT** add `input_fidelity: "high"` to `gpt-image-2` or `gpt-image-2.5-*` calls. `input_fidelity` was a legacy `gpt-image-1` / `gpt-image-1.5` parameter; `gpt-image-2` processes inputs at high fidelity natively and returns HTTP `400 invalid_value` if `input_fidelity` is supplied.
   - The real parameter levers for the configured models are:
     - OpenAI direct: unlock `quality: "high"` (especially for 3+ subjects) and prefer `gpt-image-2.5-sunburst` (detail/precision) over `gpt-image-2.5-flare` (speed).
     - Replicate Nano Banana: use `2K` resolution where supported (`nano-banana-pro` or `resolution: "2K"` for 3+ subjects).

---

### P4. Subject-Count-Blind Framing & `2:3` Vertical Crowding

**Severity:** High (Directly separates 1–2 person success from 3+ person failure)  
**Files:**
- `src/lib/replicate/generate.ts:368-419, 530-750`
- `src/lib/themes.ts`

**What goes wrong:**
- `buildVariantPrompt()` (`src/lib/replicate/generate.ts:368-374`) does **not** receive `subjects.length` or subject roles.
- Every shoot — whether 1 person or 8 people — gets the exact same `CompositionMode` lanes, including:
  - `environmentalMode()` (`lines 672-685, 736-750`): `cameraDistance: "moderate-wide"`, `facePriority: "medium"`, `subjectSize: "subjects occupy roughly 40-55% of image height"`, `backgroundComplexity: "rich"`.
  - `slot 4 composition` (`lines 576-590`): `subjectSize: "subjects occupy roughly 35-50% of image height"`.
- Many flagship photoreal themes default to `aspectRatio: "2:3"` (`kinfolk-kitchen`, `leibovitz-studio`, `stacked-love`, `film-noir`, `christmas-morning`, etc.). Placing 4–6 people into a narrow `2:3` vertical frame at 40–55% height shrinks every face to a tiny cluster of pixels or forces faces to overlap/stack.
- `MAX_SHOT_SUBJECTS = 8` (`src/lib/generation-limits.ts:2`), with a soft warning only at `5` (`line 5`), yet there is zero prompt/framing adaptation when `subjects.length >= 3`.

**Prevention:**
- Pass `subjects` (or `subjectCount` + roles) into `buildVariantPrompt()`.
- For `subjects.length >= 3`:
  - Enforce `facePriority: "critical"` or `"high"` across all 4 variants — eliminate `35-50%` distant environmental crops.
  - Require medium-close or waist-up / three-quarter group framing where every face is large, front-facing (or 3/4 max), evenly lit, and unobstructed.
  - Default or recommend `3:2` landscape framing for 4+ subjects (or staggered two-row seating/standing in `2:3` so faces stay large).

---

### P5. `vibe-reference` Mode Identity Contamination (Stranger Faces in Image 1)

**Severity:** Critical whenever `generationMethod === "vibe-reference"` is enabled  
**Files:**
- `src/lib/vibe-reference.ts:72-151`
- `src/lib/generation-demo-manifest.json`

**What goes wrong:**
In `vibe-reference` mode, `buildReferenceOutputInputs()` (`src/lib/vibe-reference.ts:147`) constructs:

```ts
// src/lib/vibe-reference.ts:147
imageKeys: [demo.key, ...selfieKeys],
```

where `demo.key` is a sample portrait (`/samples/theme-*.jpg`) containing **strangers' faces**, placed in **Image 1** (the primary anchor slot for `/v1/images/edits` and Replicate multi-image models).
The prompt (`src/lib/vibe-reference.ts:94-97`) tries to override this with text:
> `"Recreate the portrait in image 1 using only the 4 people in images 2–5... Use image 1 for medium, visual style, and arrangement only; use the later images for identity."`

**Why it fails:**
1. **Identity bleed from Image 1 strangers:** Image-editing models treat Image 1 as the structural/pixel prior. Facial structure, skin tone, hair, and cast count from the strangers in the demo photo bleed into the generated family — especially when the user's family size/ages don't match the demo photo's cast.
2. **Zero per-slot variation:** When a single theme is selected, `buildReferenceOutputInputs()` (`lines 113-150`) generates **4 identical prompts** with **identical `imageKeys`**, producing 4 near-duplicate attempts at the exact same demo pose (repeating any cast-count mismatch 4 times).
3. **Filename 0-index vs prompt 1-index mismatch on OpenAI direct:** `src/lib/openai/images.ts:46` uploads blobs named `reference-0.jpg`, `reference-1.jpg`, ... while `buildReferencePrompt()` refers to `image 1`, `image 2`, ... (low impact alone, but adds ambiguity if the model reads multipart filenames).

**Prevention:**
- Do not use stranger-containing demo portraits as Image 1 for multi-person shoots (or if style-reference is ever used, place subject references first and use faceless/style-only mood boards or blurred-face composition references, never crisp stranger faces in slot 1).

---

## Moderate Pitfalls (Compounding Input & Prompt Degradation)

### P6. Reference Upload, Cropping & Compression Defects

**Severity:** High (Garbage-in = garbage-out for every downstream model)  
**Files:**
- `src/components/studio/FaceCropDialog.tsx:7-187, 349-366`
- `src/lib/storage.ts:86-107`
- `src/lib/roster-queries.ts:147-179`
- `src/app/api/upload/finalize/route.ts:27-77`

**Concrete bugs & anti-patterns found:**
1. **`MIN_ZOOM = 0.82` bakes solid beige letterbox bars (`#fbf8f3`) into the reference photo (`FaceCropDialog.tsx:10, 161-173`):**
   ```ts
   // src/components/studio/FaceCropDialog.tsx:10, 161-162
   const MIN_ZOOM = 0.82;
   ...
   ctx.fillStyle = "#fbf8f3";
   ctx.fillRect(0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);
   ```
   When a user zooms below `1.0`, the image shrinks inside the `4:5` stage and `#fbf8f3` cream borders are permanently burned into the saved `1024x1280` JPEG. These artificial borders reduce face area and can leak cream frames into generated images. `MIN_ZOOM` should be `1.0` so the photo always covers the crop frame.
2. **"Use full photo" has equal visual weight to "Use crop" and zero multi-face / face-size validation (`FaceCropDialog.tsx:349-366`, `finalize/route.ts`):**
   - Both `"Use crop"` and `"Use full photo"` are styled identically (`btn btn-ghost btn-sm`). Users routinely upload uncropped group photos, full-body vacation shots, or screenshots.
   - Sending a group photo as a single person's reference image immediately breaks multi-person identity mapping (the model sees 3 faces in `reference image 1`).
   - Neither client nor server checks minimum resolution or face pixel size (`saveReferencePhoto` only caps the *maximum* at `2048px`, `src/lib/storage.ts:93-96`).
3. **Silent blurry upscaling on high zoom (`FaceCropDialog.tsx:137-139`):**
   - Always exports at `1024x1280`. Zooming to `MAX_ZOOM = 3` on a low-res source photo silently upscales a tiny face crop to `1024x1280` via canvas interpolation, masking the low source quality from server checks.
4. **Double lossy JPEG compression (`FaceCropDialog.tsx:184-185` + `src/lib/storage.ts:99-102`):**
   - Client encodes JPEG at `0.92`, then `saveReferencePhoto()` unconditionally re-encodes to `jpeg({ quality: 88, mozjpeg: true })` even when the uploaded image is already a normalized `1024x1280` JPEG.
5. **Single photo per person enforced destructively (`src/lib/roster-queries.ts:165-179`, `src/lib/generate-queries.ts:1277-1290`):**
   - Uploading a new photo deletes all existing photos for that person. Restricting each person to 1 photo makes the pipeline brittle to bad lighting, extreme angles, or sunglasses in that single selfie (though note: for 3+ people, sending *too many* mixed-quality photos per person also hits the 10-image API cap in `OpenAIImageInput` (`src/lib/openai/image-input.ts:13`) and `flux-3-image` (`src/lib/replicate/generate.ts:224`), so 1–2 clean, tightly cropped face+shoulders photos per person is the sweet spot).

---

### P7. `stripCompositionLanguage()` Actively Deletes Likeness-Protective Phrases

**Severity:** Moderate–High (Affects 100% of `current-prompt` shoots)  
**Files:**
- `src/lib/replicate/generate.ts:450-480`

**What goes wrong:**
```ts
// src/lib/replicate/generate.ts:468-473
.replace(/\bwith slight natural face turns(?: toward camera)?(?: for readable faces)?\b/giu, "")
.replace(/\breadable faces?\b/giu, "")
.replace(/\bfaces readable\b/giu, "")
.replace(/\bevenly spaced(?: one behind another)?\b/giu, "")
.replace(/\bwithout overlap\b/giu, "")
```
- The function removes `"readable faces"`, `"faces readable"`, `"evenly spaced"`, and `"without overlap"` from carefully authored variation prompts in `src/lib/theme-variations.ts`.
- It also replaces concrete framing words (`full-body`, `head-to-toe`) with `"clear"`, producing mangled sentences like `"heroic vertical composition and ."` or `"subjects standing clear on a dramatic concert stage"`.

---

### P8. Theme & Variation Prose Explicitly Requests Face-Destroying Artifacts

**Severity:** Moderate–High (Affects ~30% of themes)  
**Files:**
- `src/lib/themes.ts`
- `src/lib/theme-variations.ts`

**Concrete examples that directly contradict facial likeness:**
- **Motion blur & soft focus on faces:**
  - `vintage-polaroid` (`src/lib/themes.ts:163-165`, `theme-variations.ts:23-26`): `"hotspot on faces"`, `"slight motion blur on one subject"`, `"soft focus"`, `"one person slightly cropped by the Polaroid edge"`, `"one subject blurred by motion"`.
  - `noughties-family-throwback` / Y2K (`src/lib/themes.ts:538-540`, `theme-variations.ts:74`): `"hot center hotspot on the nearest faces"`, `"slight red-eye"`, `"soft focus, slight motion blur"`, `"one subject cropped candidly"`.
- **Harsh shadows & occlusion across faces:**
  - `film-noir` (`src/lib/themes.ts:261-263`): `"sharp slatted shadow pattern across faces and wall, no fill"`, `"heavy silver-gelatin grain, crushed blacks"`.
  - `pop-icon-stage-portrait` (`theme-variations.ts:43`): `"optional sunglasses"` (sunglasses destroy eye recognition).
  - `stacked-love` (`theme-variations.ts:36`): `"cheeks and shoulders overlapping"` (conflicts with `"Avoid heavy face overlap"` in `generate.ts:756`).
- **Profile / turned-away poses:**
  - `iconic-crosswalk-album-cover` (`theme-variations.ts:59, 62`): `"mostly side-facing bodies"` (models struggle to preserve likeness from a frontal selfie when rendering a side profile).
  - `leibovitz-studio` (`theme-variations.ts:30`): `"one subject slightly turned away"`.
  - `golden-hour-beach` (`theme-variations.ts:5`): `"full bodies visible... one person glancing back"`.

---

### P9. Kids, Babies, Pets & Legacy Refine Gaps

**Severity:** Moderate  
**Files:**
- `src/lib/prompts.ts:106-213`
- `src/lib/roster-queries.ts:9`
- `src/lib/generate-queries.ts:230-260`
- `src/lib/replicate/refine.ts:11-29`

**What goes wrong:**
1. **No age differentiation for children (`adult | child | pet` only):** A newborn, a 3-year-old, and a 14-year-old are all `"child"`. Combined with `"Maintain realistic adult-child height differences"` (`src/lib/prompts.ts:155`), models frequently age babies up into elementary-school kids or shrink teenagers into small children, causing instant thumbs-down from parents.
2. **Pets named without species keywords become generic `"pet 1"`:** `petLabel()` (`src/lib/prompts.ts:208-213`) only checks if `subject.name` contains `cat`/`dog`. A golden retriever named `"Luna"` is labeled `"pet 1"`, weakening breed/species anchoring.
3. **`Theme.supportsPets: false` is not enforced in `startGeneration()` (`src/lib/generate-queries.ts`):** Themes like `stacked-love` and `film-noir` mark `supportsPets: false`, yet `startGeneration` allows pet subjects through, creating awkward prompt conflicts.
4. **Legacy `src/lib/replicate/refine.ts:14-24` drops all reference photos:** `input_images: [publicUrl(args.baseImage.relativePath)]` sends ONLY the generated image at `quality: "medium"` on `gpt-image-2`, never the original family reference photos — causing cumulative identity drift on every refinement pass. (Note: `src/lib/refine-queries.ts:208-255` does pass references for regeneration; verify `replicate/refine.ts` is not still invoked on any refine path.)

---

## Phase-Specific Warnings for Roadmap

| Phase Topic | Likely Pitfall | Mitigation |
|-------------|---------------|------------|
| **Reference Upload & Cropping** | Allowing `MIN_ZOOM < 1.0` bakes `#fbf8f3` bars; allowing uncropped group photos pollutes single-subject references; double-JPEG degrades eyes | Set `MIN_ZOOM = 1.0`, make "Use crop" the primary CTA, add client/server face-count & min-resolution guardrails, avoid re-encoding already-normalized JPEGs (or raise quality to 95 / PNG for crops) |
| **Prompt Architecture Refactor** | Keeping `Expression override:` or burying `Reference identity map` below 200 words of camera boilerplate; breaking `getReferenceMap` when adding `locationReferencePath` or >1 photo/person | Put concise, named, spatially anchored identity map FIRST; remove `Expression override:` & `expressionFlexibility=` metadata; map `locationReferencePath` explicitly as environment-only; remove `stripCompositionLanguage()` deletions of `"readable faces"` / `"without overlap"` |
| **Multi-Person (3+) Framing & Model Tuning** | Passing `input_fidelity` to `gpt-image-2` / `2.5` (causes HTTP 400); keeping `quality: "medium"` or `1K` resolution on 3+ person shots; keeping `35–50%` distant crops for 4+ people | Unlock `quality: "high"` in `OpenAIImageInput` & `startGeneration` (prefer `sunburst` for 3+); use `2K` on Nano Banana for 3+ subjects; make `buildVariantPrompt` subject-count-aware (tighter waist-up/three-quarter framing, front/3/4 faces, `3:2` landscape bias for 4+ subjects) |
| **`vibe-reference` Mode** | Sending stranger-filled demo portraits as Image 1 | Do not roll out `vibe-reference` with stranger faces in Image 1; keep `current-prompt` (rebuilt) as primary path or isolate style-only non-face references |
| **Theme Catalog Hygiene** | Leaving `"motion blur"`, `"soft focus"`, `"slatted shadow across faces"`, `"sunglasses"`, and `"cropped by edge"` in theme/variation strings | Audit and soften face-occluding/blurring directives in `themes.ts` and `theme-variations.ts` so stylistic flavor applies to background/lighting without degrading facial features |

---

## Sources

- **Direct codebase audit (HIGH confidence):**
  - `src/lib/generate-queries.ts` (lines 230–553, 866–906, 1258–1292)
  - `src/lib/prompts.ts` (lines 1–220)
  - `src/lib/replicate/generate.ts` (lines 1–883)
  - `src/lib/replicate/models.ts` (lines 1–186)
  - `src/lib/replicate/refine.ts` (lines 1–47)
  - `src/lib/openai/image-input.ts` (lines 1–21)
  - `src/lib/openai/images.ts` (lines 1–67)
  - `src/lib/openai/jobs.ts` (lines 1–253)
  - `src/lib/vibe-reference.ts` (lines 1–189)
  - `src/lib/generation-method.ts` (lines 1–17)
  - `src/lib/generation-limits.ts` (lines 1–5)
  - `src/lib/themes.ts` (lines 1–300, 3400–3545, plus keyword audit)
  - `src/lib/theme-variations.ts` (lines 1–300, plus keyword audit)
  - `src/components/studio/FaceCropDialog.tsx` (lines 1–397)
  - `src/app/api/upload/finalize/route.ts` (lines 1–77)
  - `src/lib/roster-queries.ts` (lines 1–201)
  - `src/lib/storage.ts` (lines 1–292)
  - `src/lib/admin-queries.ts` (lines 23–62)
- **OpenAI Image Edits API specification (HIGH confidence, verified via web search):** Confirmed `input_fidelity` is a legacy `gpt-image-1` / `1.5` parameter and must be omitted on `gpt-image-2` (throws HTTP 400 `invalid_value`) and `gpt-image-2.5-*` (where `quality` and `sunburst` vs `flare` control precision).
