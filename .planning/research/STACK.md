# Technology Stack & Configured Models

**Project:** FamilyShoot — Identity & Likeness Quality Fix
**Researched:** 2026-12-10
**Scope:** Existing brownfield Next.js app — strictly constrained to already-configured Replicate & OpenAI models, existing `sharp` image pipeline, reference handling, cropping, and prompt engineering.
**Overall Confidence:** HIGH (all repo configurations verified directly from source and tests; external model schema details cross-checked against provider documentation).

---

## 1. Core Runtime & Image-Processing Stack (Verified from Repo)

| Component | Package / Version | Code Location | Role in Generation & Reference Pipeline |
|-----------|-------------------|---------------|-----------------------------------------|
| Framework | `next@16.5.0`, `react@19.3.1`, `node >=24.22.1 <25` | `package.json` | Server actions, Route Handlers (`runtime = "nodejs"`), `after()` background scheduling for OpenAI jobs |
| Validation | `zod@^4.6.7` | `src/lib/openai/image-input.ts`, `src/lib/generate-queries.ts` | Strict schema validation for generation requests & persisted OpenAI job payloads |
| Image Processing | `sharp@0.35.6` | `src/lib/storage.ts`, `src/lib/openai/jobs.ts`, `src/lib/replicate/upscale.ts`, `src/lib/watermark.ts`, `src/lib/merch-export.ts` | EXIF auto-orient, resize, JPEG encode, metadata inspection, PNG validation, watermarking, print export |
| Replicate Client | `replicate@^1.4.0` | `src/lib/replicate/client.ts`, `generate.ts`, `refine.ts`, `upscale.ts` | Async prediction fan-out (`predictions.create` / `predictions.get`) and sync `client.run` for refine/upscale |
| OpenAI Direct Client | Native `fetch` + `FormData` (no `openai` npm SDK) | `src/lib/openai/images.ts`, `jobs.ts` | Multipart `POST https://api.openai.com/v1/images/edits` with 210s `AbortSignal.timeout` and no auto-retry |
| Object Storage | `@aws-sdk/client-s3@^3.1185.0`, `@aws-sdk/s3-request-presigner@^3.1185.0` | `src/lib/storage.ts` | Cloudflare R2 presigned PUT uploads, public URLs for Replicate, direct byte reads for OpenAI |
| Database | `drizzle-orm@^0.45.4`, `postgres@^3.4.10` | `db/schema.ts` | Stores `people`, `photos` (width/height/fileName/isPrimary), `generations`, `imageJobs`, `appSettings` |

**Notable absences:** No face-detection, pose-estimation, or ML cropping package is installed. All server-side image manipulation relies exclusively on `sharp@0.35.6`.

---

## 2. Configured Image Models Inventory

All generation models are centrally registered in `src/lib/replicate/models.ts` (`MODELS` and `MODEL_CATALOG`). All 10 entries share `supportedAspectRatios: ["1:1", "3:2", "2:3"]` (`models.ts:65`).

### 2.1 Generation Models (`MODEL_CATALOG`)

| `GenerationModelId` | Provider Path | Exact Model Slug | Configured Tier / Quality | Configured Output Format | Price Label |
|---------------------|---------------|------------------|---------------------------|--------------------------|-------------|
| `gpt-image-2` *(app default)* | Replicate | `openai/gpt-image-2` | `quality: "medium"` | `jpeg` | `$0.047 / image` |
| `gpt-image-2-high` | Replicate | `openai/gpt-image-2` | `quality: "high"` | `jpeg` | `$0.128 / image` |
| `gpt-image-2.5-sunburst` | Replicate | `openai/gpt-image-2.5-sunburst` | `quality: "high"` | `jpeg` | `Approx. $0.128 / image` |
| `gpt-image-2.5-flare` | Replicate | `openai/gpt-image-2.5-flare` | `quality: "high"` | `jpeg` | `Approx. $0.13 / image` |
| `openai-sunburst-medium` | OpenAI Direct | `gpt-image-2.5-sunburst` | `quality: "medium"` *(locked)* | `png` | `US$30 / 1M output tokens` |
| `openai-flare-medium` | OpenAI Direct | `gpt-image-2.5-flare` | `quality: "medium"` *(locked)* | `png` | `US$30 / 1M output tokens` |
| `nanobanana` | Replicate | `google/nano-banana-2` | `resolution: "1K"` | `jpg` | `$0.067 / image` |
| `nano-banana-3` | Replicate | `google/nano-banana-3` | `resolution: "1K"` | `jpg` | `$0.0336 / image` |
| `nano-banana-pro` | Replicate | `google/nano-banana-pro` | `resolution: "2K"` | `jpg` | `$0.15 / image` |
| `flux-3-image` | Replicate | `black-forest-labs/flux-3-image` | `resolution: "1k"` | `jpg` | `$0.048 / image` |

*Default model fallback:* `"gpt-image-2"` (`src/lib/admin-queries.ts:33`, `db/schema.ts:152`, `src/lib/generate-queries.ts:884`).

### 2.2 Secondary Models (Refinement & Upscaling)

| Role | Model Slug | Code Location | Key Configured Parameters |
|------|------------|---------------|---------------------------|
| Post-generation Refine | `openai/gpt-image-2` | `src/lib/replicate/refine.ts:14-24` | `input_images: [publicUrl(baseImage)]`, `quality: "medium"`, `output_format: "jpeg"`, `moderation: "low"`. **Gap:** Does not pass subject reference photos—only the generated portrait. |
| Upscaler (primary) | `philz1337x/clarity-upscaler` | `src/lib/replicate/upscale.ts:16-25` | `scale_factor: 2 | 4`, `dynamic: 6`, `creativity: 0.25`, `resemblance: 0.6`, `output_format: "jpg"` |
| Upscaler (fallback) | `nightmareai/real-esrgan` | `src/lib/replicate/upscale.ts:27-33` | `scale: 2 | 4`, `face_enhance: true` |

---

## 3. Exact API Input Shapes, Parameters & Limits by Model Family

### 3.1 OpenAI Direct (`openai-sunburst-medium`, `openai-flare-medium`)
- **Code:** `src/lib/openai/images.ts:19-67`, `src/lib/openai/image-input.ts:5-21`, `src/lib/openai/jobs.ts:24-53`
- **Endpoint:** `POST https://api.openai.com/v1/images/edits` (`multipart/form-data`)
- **Exact payload sent:**
  - `model`: `"gpt-image-2.5-sunburst"` | `"gpt-image-2.5-flare"`
  - `quality`: `"medium"` (strictly constrained to `z.literal("medium")` in `OpenAIImageInput`)
  - `size`: `"1024x1024"` (`1:1`) | `"1536x1024"` (`3:2`) | `"1024x1536"` (`2:3`)
  - `output_format`: `"png"`
  - `moderation`: `"low"`
  - `prompt`: string (`1..32000` chars)
  - `n`: `"1"`
  - `image[]`: ordered binary `Blob`s read directly from R2 (`reference-0.jpg`, `reference-1.jpg`, ...), preserving array order.
- **`input_fidelity` flag:** **NOT supported / NOT sent.** Explicitly asserted absent in `tests/openai-images.test.ts:48` (`assert.equal(form.has("input_fidelity"), false)`). On OpenAI's 2.5 image models, `input_fidelity` (from legacy `gpt-image-1`/`1.5`) is omitted/deprecated; fidelity is governed by model choice (`sunburst` for precision/identity vs `flare` for speed) and `quality` tier (`low`, `medium`, `high`, `xhigh`, `max`, `auto`).
- **Limits:**
  - OpenAI API: up to **16 images** in `image[]`, each **< 50 MB**, formats `jpg`/`png`/`webp`.
  - Current app enforcement: `imageKeys` capped at `.min(1).max(10)` (`image-input.ts:13`), per-file check `< 50 MB` (`images.ts:36`), and `MAX_SHOT_SUBJECTS = 8` (`src/lib/generation-limits.ts:2`).

### 3.2 OpenAI via Replicate (`gpt-image-2`, `gpt-image-2-high`, `gpt-image-2.5-sunburst`, `gpt-image-2.5-flare`)
- **Code:** `src/lib/replicate/generate.ts:266-274`
- **Exact payload sent:**
  ```ts
  {
    prompt,
    input_images: args.imageUrls, // public R2 URLs
    aspect_ratio: args.aspectRatio, // "1:1" | "3:2" | "2:3"
    quality: args.providerSettings?.quality ?? model.gptImageQuality ?? "medium",
    number_of_images: 1,
    output_format: args.providerSettings?.outputFormat ?? "jpeg",
    moderation: args.providerSettings?.moderation ?? "low",
  }
  ```
- **`input_fidelity` flag:** Not sent. Verified against OpenAI & Replicate documentation: `gpt-image-2` natively runs high-fidelity input processing and strict schemas may ignore/reject `input_fidelity`; `gpt-image-2.5-*` uses `quality` (`low` | `medium` | `high` | `xhigh` | `max` | `auto`) rather than a separate fidelity toggle.
- **Limits:** App enforces `maxImages = 10` in vibe-reference mode (`src/lib/generate-queries.ts:309`). `gpt-image-2` natively degrades noticeably when juggling > 4–5 distinct uncropped faces unless inputs are tightly framed and cleanly mapped.

### 3.3 Google Nano Banana via Replicate (`nanobanana`, `nano-banana-3`, `nano-banana-pro`)
- **Code:** `src/lib/replicate/generate.ts:248-265`
- **Exact payload sent:**
  ```ts
  // nanobanana (google/nano-banana-2) & nano-banana-3 (google/nano-banana-3)
  {
    prompt,
    image_input: args.imageUrls,
    aspect_ratio: args.aspectRatio,
    resolution: args.modelId === "nano-banana-3" ? "1K" : (args.providerSettings?.resolution ?? "1K"),
    output_format: args.providerSettings?.outputFormat ?? "jpg",
  }
  // nano-banana-pro (google/nano-banana-pro) adds:
  //   resolution: args.providerSettings?.resolution ?? "2K"
  //   safety_filter_level: args.providerSettings?.safetyFilterLevel ?? "block_only_high"
  ```
- **Model capabilities & limits:**
  - `image_input` supports up to **14 reference images** across all three Nano Banana models (`nano-banana-2`, `nano-banana-3`, `nano-banana-pro`).
  - *Code note:* `src/lib/generate-queries.ts:309` currently sets `maxImages = 14` for `nanobanana` and `nano-banana-pro`, but falls into the `10` branch for `nano-banana-3`.
  - Output `resolution` supports `"1K"`, `"2K"`, and `"4K"` across the family (currently locked to `"1K"` on `nanobanana` and `nano-banana-3`, `"2K"` on `nano-banana-pro`).

### 3.4 Black Forest Labs FLUX 3 Image via Replicate (`flux-3-image`)
- **Code:** `src/lib/replicate/generate.ts:224-226, 239-247`
- **Exact payload sent:**
  ```ts
  {
    prompt,
    images: args.imageUrls,
    aspect_ratio: args.aspectRatio,
    resolution: "1k", // lowercase; schema supports "768sq" | "1k" | "1.5k" | "2k" | "4k"
    output_format: "jpg",
    grounding: false,
  }
  ```
- **Limits:**
  - Hard-capped at **10 reference images** (enforced both by Replicate schema and `generate.ts:224-226`).
  - Each reference image must be **>= 256×256 px** and **<= 16 MP**.

---

## 4. Current Reference Upload & Image-Processing Pipeline

Understanding how a user photo travels from browser to model reveals where facial likeness is currently degraded:

1. **Client Upload (`src/lib/upload-client.ts` -> `/api/upload/sign` -> R2 `tmp/uploads/<userId>/...`):**
   - Browser uploads raw file directly to R2 via presigned PUT (bypasses Vercel 4.5 MB body limit).
2. **Finalize Route (`src/app/api/upload/finalize/route.ts`):**
   - Enforces `MAX_BYTES = 20 MB` via `HEAD`, reads full buffer into memory, calls `addPhotoToPerson()`, deletes temp key in `after()`.
3. **Normalization (`src/lib/storage.ts:86-107`, `saveReferencePhoto`):**
   - Decodes via `sharp(buffer, { failOn: "none" }).rotate()` (auto-orients EXIF).
   - Validates decoded format is in `{"jpeg", "png", "webp", "heif"}`.
   - Resizes **only if** `width > 2048 || height > 2048` using `fit: "inside", withoutEnlargement: true`.
   - Encodes JPEG `quality: 88, mozjpeg: true`, strips EXIF, saves to `uploads/<personId>/<nanoid>.jpg`.
   - **Critical Gaps:**
     - **No cropping or framing:** Full-body, wide-angle, or group photos are stored and sent verbatim. A face occupying 10% of a 2048px photo arrives at the model's vision encoder as a tiny low-signal patch surrounded by distracting clothing and background.
     - **No minimum-resolution validation:** Blurry or tiny (< 256px) photos are accepted silently (and `< 256px` violates FLUX 3 Image's minimum input size).
     - **No multi-face warning or crop isolation:** If a user uploads a couple/group photo for one person, the model receives multiple faces in a single slot and cannot tell which person to extract.
4. **Single-Photo-Per-Person Constraint (`src/lib/roster-queries.ts:40-44, 147-179`):**
   - `addPhotoToPerson` deletes all previous photos for that person; `listRoster` maps strictly 1 photo per person (`photoByPerson`).
   - `buildReferenceUrls` (`src/lib/replicate/generate.ts:307-321`) flattens `subjects.flatMap(s => s.referencePaths)` + optional `locationReferencePath`.
   - `buildReferenceOutputInputs` (`src/lib/vibe-reference.ts:106-151`) builds `[demo.key, ...selfieKeys]` (index 0 = style demo, indices 1..N = subjects).

---

## 5. Multi-Person (3+) Facial Likeness: Model Capabilities, Limitations & Engineering Leverage

Because we are strictly keeping the configured models, likeness improvements must exploit what these exact models respond to natively:

### 5.1 Multi-Image Array vs. Composite Reference Sheet
| Approach | Compatibility Across Configured Models | Pros for 3+ People | Cons / Risks | Recommendation |
|----------|----------------------------------------|--------------------|--------------|----------------|
| **Individual cropped portrait per array slot** (`image[]` / `input_images` / `image_input` / `images`) | Native on **all 4 families** (limits: 10 on FLUX 3 / app GPT cap, 14 on Nano Banana, 16 on OpenAI Direct) | Maximizes per-face vision-encoder token resolution; clean 1-to-1 index mapping (`image 1`, `image 2`, ...); zero cross-tile bleeding | Subject count + demo/location must stay `<= 10` (satisfied by `MAX_SHOT_SUBJECTS = 8` + 1 demo = 9) | **Primary strategy.** Crop every subject reference to a clean, tight head-and-shoulders portrait (e.g., `1024×1024` or `4:5`) before sending. |
| **`sharp`-composited labeled reference sheet** (single grid image with borders + text labels) | Native on all 4 families (uses 1 image slot) | Frees array slots if ever sending >1 angle per person; explicit on-image name/index labels can help some models bind identity | Divides a single image's vision-encoder budget across all N faces (severe detail loss for 4–8 people); text labels can leak into generated outputs | **Do NOT use as default for 1-photo-per-person shoots.** Only consider as an opt-in/experimental fallback for multi-angle per-person packs or if array slot limits are hit. |

### 5.2 Model-Specific Multi-Person (3+) Limits & Sweet Spots

1. **Google Nano Banana (`nano-banana-2`, `nano-banana-3`, `nano-banana-pro`):**
   - **Hard input limit:** 14 images (`image_input`).
   - **Multi-person likeness sweet spot:** Documented to preserve up to **~5 distinct subjects** reliably (~6 total reference images); beyond 5 subjects, identity drift and feature averaging increase sharply.
   - **Resolution leverage:** `1K` output (`nanobanana`, `nano-banana-3`) starves small faces in 3+ person wide shots. `2K` (`nano-banana-pro` or bumping `resolution` where budget allows) gives ~4× the pixel area per face.
2. **OpenAI GPT Image (`gpt-image-2`, `gpt-image-2.5-sunburst`, `gpt-image-2.5-flare`):**
   - **Hard input limit:** 16 images on OpenAI Direct (`image[]`), 10 in current app schema (`OpenAIImageInput` & Replicate vibe-reference cap).
   - **Fidelity lever:** Do **not** add `input_fidelity` (unsupported/deprecated on 2.5 and explicitly tested absent). Fidelity is controlled by **model choice** (`gpt-image-2.5-sunburst` > `gpt-image-2-high` > `gpt-image-2.5-flare` > `gpt-image-2` medium) and **`quality`** (`medium` vs `high`, plus `xhigh`/`max` on 2.5 if OpenAI Direct schema is opened beyond `z.literal("medium")`).
   - **Multi-person behavior:** Strongest spatial/layout reasoning, but when fed uncropped full-body photos or `medium` quality for 3+ people, it defaults toward "idealized/averaged" faces—especially when prompts tell it to override expressions (`generate.ts:411-415`).
3. **Black Forest Labs FLUX 3 Image (`flux-3-image`):**
   - **Hard input limit:** 10 images (`images`), min `256×256` per image.
   - **Multi-person behavior:** Relies heavily on explicit 1-indexed image-to-subject role assignment in the prompt (`Image 1`, `Image 2`, ...). Currently configured at `resolution: "1k"` (`generate.ts:244`), which limits facial pixel density for 3+ person group shots; schema natively supports `"1.5k"` and `"2k"`.

### 5.3 What `sharp@0.35.6` Can Do Natively (Zero New Dependencies)
- **Explicit crop extraction:** `sharp(buf).rotate().extract({ left, top, width, height }).resize(1024, 1024, { fit: "inside" })` — pairs cleanly with a lightweight client-side crop box (user-confirmed or browser `FaceDetector` / aspect guide) sent alongside `tempKey` to `/api/upload/finalize`.
- **Smart-crop fallback:** `sharp(buf).rotate().resize({ width: 1024, height: 1024, fit: "cover", position: sharp.strategy.attention })` (or `"north"` / top-weighted crop for vertical portraits) when no explicit crop box is supplied.
- **Upload quality gating:** `sharp(buf).metadata()` can enforce minimum pixel dimensions (e.g., `>= 256px` for FLUX 3 compatibility, warning `< 512px`) and extreme aspect-ratio warnings at finalize time.
- **Non-destructive derivatives:** Store the cropped reference alongside (or derived from) the original in R2 so existing roster photos can be re-cropped without forcing users to re-upload.

### 5.4 Prompt & Reference-Binding Friction in Current Code
Even with perfect crops, three codebase-level behaviors currently fight multi-person likeness across all configured models:
1. **Aggressive expression override (`src/lib/replicate/generate.ts:411-415`):** Instructs *"Do not preserve the exact expression, smile shape, eyebrow tension, mouth shape, selfie emotion, or facial pose from the reference images."* Mouth shape, eye/brow tension, and smile geometry are primary facial identity cues—telling the model to discard them measurably degrades likeness.
2. **Anonymous role labels in `current-prompt` mode (`src/lib/prompts.ts:115-138`):** Maps `reference image 1 is adult 1, reference image 2 is adult 2` (dropping subject names and any visual anchors), whereas `vibe-reference` (`src/lib/vibe-reference.ts:81-84`) maps `image 2: <name> (<role>)`.
3. **Refinement drops subject references (`src/lib/replicate/refine.ts:14-24`):** `refineImage` only passes `[publicUrl(args.baseImage.relativePath)]` to `openai/gpt-image-2` at `quality: "medium"`, causing facial likeness to drift further on every refinement turn.

---

## 6. Opinionated Stack Recommendations for This Milestone

1. **Keep all 4 configured model families unchanged; do NOT add `input_fidelity` to OpenAI 2.5 or `gpt-image-2` requests.** It is deprecated on 2.5 (and guarded by `tests/openai-images.test.ts:48`). Use `quality` (`high` where applicable) and `sunburst` vs `flare` for fidelity control.
2. **Standardize on tightly-cropped individual portrait references (1 per subject slot in the native multi-image array) processed with `sharp@0.35.6`.** Target `1024×1024` (or `4:5` head-and-shoulders) JPEG `quality: 90–92` derivatives, enforcing `>= 256px` minimum dimensions (satisfying FLUX 3's floor) and non-destructive storage in R2.
3. **Fix the `nano-banana-3` max-image inconsistency in `src/lib/generate-queries.ts:309`** (`nano-banana-3` supports 14 images like `nanobanana` and `nano-banana-pro`, not 10).
4. **Do NOT build a composite contact sheet as the primary reference format.** Individual cropped images give every configured model maximum per-face encoder resolution for 3–8 subjects (and `MAX_SHOT_SUBJECTS = 8` + 1 demo = 9 already fits inside every model's 10–16 image ceiling).
5. **Preserve subject references on refinement (`src/lib/replicate/refine.ts`)** where feasible—`openai/gpt-image-2` already accepts `input_images` as an array, so passing `[baseImage, ...subjectRefs]` prevents likeness drift during edits.

---

## Sources

- **Codebase (HIGH confidence):**
  - `package.json`
  - `src/lib/replicate/models.ts`
  - `src/lib/replicate/generate.ts`
  - `src/lib/replicate/refine.ts`
  - `src/lib/replicate/upscale.ts`
  - `src/lib/openai/images.ts`, `src/lib/openai/image-input.ts`, `src/lib/openai/jobs.ts`
  - `src/lib/storage.ts`, `src/lib/roster-queries.ts`, `src/lib/upload-client.ts`
  - `src/app/api/upload/finalize/route.ts`
  - `src/lib/generate-queries.ts`, `src/lib/vibe-reference.ts`, `src/lib/prompts.ts`, `src/lib/generation-limits.ts`
  - `tests/openai-images.test.ts`, `tests/vibe-reference-generation.test.ts`
- **External Model Documentation (HIGH/MEDIUM confidence, cross-checked):**
  - OpenAI Images Edits API (`/v1/images/edits`) & GPT Image 2 / 2.5 (`sunburst`, `flare`) specs: up to 16 input images, <50 MB each, `input_fidelity` omitted/deprecated on 2.5 in favor of `quality` tiers (`low`..`max`) and model variant.
  - Replicate schemas for `google/nano-banana-2`, `google/nano-banana-3`, `google/nano-banana-pro`: `image_input` max 14 images, `1K`/`2K`/`4K` resolutions, ~5-subject consistency sweet spot.
  - Replicate schema for `black-forest-labs/flux-3-image`: `images` max 10 images (256×256 to 16 MP), `resolution` enum `768sq`/`1k`/`1.5k`/`2k`/`4k`.
