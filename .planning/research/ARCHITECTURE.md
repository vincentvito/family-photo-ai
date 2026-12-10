# Architecture: Generation & Reference Pipeline

**Domain:** FamilyShoot — Brownfield Next.js Multi-Provider AI Portrait Pipeline (Identity & Likeness Quality Fix)
**Researched:** 2026-12-10
**Confidence:** HIGH (directly verified from source code across all pipeline modules)
**Constraint:** Keep existing configured models (`MODEL_CATALOG` on Replicate and direct OpenAI); fix reference handling, cropping, and prompt engineering only.

---

## Executive Summary

FamilyShoot has **no reference-sheet, collage, or composite-image assembly** anywhere in the generation pipeline. Every provider path transmits an ordered array of individual reference images—public Cloudflare R2 URLs for Replicate models, and private R2 bytes streamed as multipart `image[]` Blobs for direct OpenAI (`POST /v1/images/edits`).

Tracing a family member's photo from browser selection to provider API reveals **seven concrete architectural failure points** that directly degrade identity and likeness fidelity:

1. **Uncropped / letterboxed / double-compressed reference inputs:** `FaceCropDialog` allows zooming out to `0.82` (baking `#fbf8f3` cream letterbox bars into the reference JPEG), exports at JPEG quality `0.92` before `saveReferencePhoto` re-encodes at `88`, offers a "Use full photo" bypass, and `BulkAddPeopleDialog` bypasses cropping altogether. Server-side `saveReferencePhoto` performs zero face detection, resolution-floor validation, or aspect normalization.
2. **One-photo-per-person hard cap & dropped metadata:** `addPhotoToPerson` deletes all prior photos for a person on upload; `loadRosterAsSubjects` emits at most 1 path per subject and drops `people.notes` (never queried or passed to prompts).
3. **Aggressive expression-override & composition-mode boilerplate in `buildVariantPrompt`:** In `current-prompt` mode (the default), `buildVariantPrompt` prepends a 9-line `Variant composition mode` block that can shrink subjects to `35–55%` height (`facePriority: "medium"`) and appends an explicit `Expression override` instructing the model *not* to preserve smile shape, mouth shape, eyebrow tension, or facial pose from references—destabilizing facial geometry, especially on children.
4. **Anonymous subject mapping vs. named mapping:** `prompts.ts:getReferenceMap` strips subject names (`reference image 1 is adult 1`), whereas `vibe-reference.ts:buildReferencePrompt` includes them (`image 2: Alice (adult)`).
5. **Unmapped `locationReferencePath`:** Custom shoots append `locationReferencePath` as the final image in both Replicate (`buildReferenceUrls`) and OpenAI (`directInputs.imageKeys`), but `buildGenerationPrompt` never references that extra image—contradicting `"Subjects: exactly N subjects only"`.
6. **Zero variant diversity & demo-face bleed in `vibe-reference`:** When one theme is selected, `buildReferenceOutputInputs` generates 4 identical prompts and 4 identical `[demo, ...selfies]` arrays, and passes a demo image containing *other people's faces* as `image 1`.
7. **Provider & refine parity gaps:** Direct OpenAI is schema-locked to `quality: "medium"` and `outputFormat: "png"` (missing `input_fidelity` and `high` quality options), Replicate `current-prompt` fails to snapshot selfies before fan-out (unlike OpenAI and `vibe-reference`), and Replicate `refineImage` ignores `generationMethod === "vibe-reference"` and `slot.basePrompt`.

---

## End-to-End Data Flow

```mermaid
flowchart TD
  subgraph Client["1. Client Capture & Upload"]
    AddDlg["AddPersonDialog / EditPersonDialog / PersonCard"] --> Crop["FaceCropDialog.tsx<br/>4:5 canvas 1024x1280 JPEG 0.92<br/>(or 'Use full photo' raw File)"]
    BulkDlg["BulkAddPeopleDialog.tsx<br/>(bypasses FaceCropDialog)"] --> UploadClient
    Crop --> UploadClient["src/lib/upload-client.ts<br/>uploadRosterPhoto()"]
  end

  subgraph Ingest["2. Presigned R2 Upload & Normalization"]
    UploadClient --> Sign["POST /api/upload/sign<br/>tmp/uploads/{userId}/{nanoid16}"]
    Sign --> R2Tmp["Direct PUT to Cloudflare R2"]
    R2Tmp --> Finalize["POST /api/upload/finalize"]
    Finalize --> AddPhoto["roster-queries.ts:addPhotoToPerson()<br/>replaces & deletes prior photos"]
    AddPhoto --> SaveRef["storage.ts:saveReferencePhoto()<br/>sharp().rotate() -> max 2048px<br/>JPEG q=88 mozjpeg, strip EXIF"]
    SaveRef --> R2Ref["R2: uploads/{personId}/{nanoid10}.jpg<br/>DB: photos (1 active row/person)"]
  end

  subgraph Launch["3. Shoot Launch & Orchestration"]
    ThemeBoard["ThemeBoard.tsx + SubjectPicker.tsx<br/>POST /api/generate"] --> StartGen["generate-queries.ts:startGeneration()"]
    StartGen --> LoadRoster["loadRosterAsSubjects()<br/>1 photo/person, ordered by createdAt<br/>(re-sorted by subjectIds ONLY in vibe-reference)"]
    LoadRoster --> MethodBranch{"generationMethod"}
  end

  subgraph PromptAssembly["4. Prompt & Reference Assembly"]
    MethodBranch -->|"current-prompt<br/>(default, cards, custom)"| BasePrompt["prompts.ts:buildGenerationPrompt()<br/>+ theme-variations.ts (4 slots)"]
    BasePrompt --> VariantWrap["replicate/generate.ts:<br/>buildGenerationPredictionPrompts()<br/>-> buildVariantPrompt()"]
    MethodBranch -->|"vibe-reference<br/>(built-in portraits only)"| VibeRef["vibe-reference.ts:<br/>buildReferenceOutputInputs()<br/>imageKeys: [demo.key, ...selfies]<br/>prompt: buildReferencePrompt()"]
  end

  subgraph CreditGate["5. Atomic Credit & Record Gate"]
    VariantWrap --> CreateRec["createGenerationRecord()<br/>pg_advisory_xact_lock(userId)<br/>insert generations + credit_usages"]
    VibeRef --> CreateRec
    CreateRec --> ProviderBranch{"MODEL_CATALOG[modelId].provider"}
  end

  subgraph OpenAIPath["6A. Direct OpenAI Path"]
    ProviderBranch -->|"'openai'"| Enqueue["openai/jobs.ts:enqueueOpenAIJobs()<br/>copies imageKeys to generations/{id}/references/openai-N<br/>inserts 4 rows in image_jobs"]
    Enqueue --> AfterWorker["after() -> processOpenAIJobs()<br/>(no auto-retry)"]
    AfterWorker --> OpenAIAPI["openai/images.ts:generateOpenAIImage()<br/>POST api.openai.com/v1/images/edits<br/>multipart FormData: image[] Blobs"]
    OpenAIAPI --> SettleOAI["settleOpenAIGeneration()<br/>refund credit if succeeded < 4"]
  end

  subgraph ReplicatePath["6B. Replicate Path"]
    ProviderBranch -->|"Replicate (default)"| RepMethod{"referenceInputs?"}
    RepMethod -->|"yes (vibe-reference)"| Preserve["preserveReferenceSelfies()<br/>copies selfies to generations/{id}/references/subject-N"]
    Preserve --> CreateRefPred["createReferencePredictions()<br/>exactPrompt: true"]
    RepMethod -->|"no (current-prompt)"| CreateGenPred["createGenerationPredictions()<br/>live uploads/ URLs (NOT copied)"]
    CreateRefPred --> RepAPI["replicate/generate.ts:createSinglePrediction()<br/>client.predictions.create({ model, input })<br/>public R2 URLs"]
    CreateGenPred --> RepAPI
    RepAPI --> Poll["GET /api/generate/[id] -> reconcileGeneration()<br/>1 auto-retry/slot; refund credit only if 0/4 succeed"]
  end
```

---

## Stage-by-Stage Component Boundaries

### Stage 1: Upload, Crop & Normalization

| File | Function / Symbol | Responsibility | Key Identity / Likeness Behavior |
|---|---|---|---|
| `src/components/studio/FaceCropDialog.tsx` | `FaceCropDialog`, `finishCrop()` | Client-side 4:5 portrait crop modal (`1024×1280`) | `MIN_ZOOM = 0.82` allows zooming *below* cover scale, filling exposed canvas edges with `#fbf8f3` cream (`lines 161–162`). Exports JPEG at `0.92` (`line 185`). Exposes `"Use full photo"` (`onUseOriginal`) which skips cropping. |
| `src/components/studio/BulkAddPeopleDialog.tsx` | `BulkAddPeopleDialog`, `saveAll()` | Multi-person batch upload (up to 10 people) | **Bypasses `FaceCropDialog` completely** (`line 185`: `uploadRosterPhoto(person.id, draft.file)`). Raw uncropped photos (group shots, landscape full-body, distant faces) go straight to R2. |
| `src/lib/upload-client.ts` | `uploadRosterPhoto()`, `uploadLocationReference()` | 3-step browser upload: `/api/upload/sign` → direct R2 PUT → `/api/upload/finalize` | Avoids Vercel's 4.5 MB body limit; max 20 MB enforced at finalize. |
| `src/app/api/upload/sign/route.ts` | `POST` | Validates MIME (`jpeg`, `png`, `webp`, `heic`, `heif`) & ownership, signs R2 PUT for `tmp/uploads/<userId>/<nanoid16>` | 300s expiry; supports both authenticated and anonymous temp-roster owners. |
| `src/app/api/upload/finalize/route.ts` | `POST` | HEAD-checks `size <= 20MB`, reads bytes from R2, calls `addPhotoToPerson()`, deletes temp object in `after()` | Clean server boundary for adding pre-storage image inspection (resolution floor, face check) without changing client contracts. |
| `src/lib/roster-queries.ts` | `addPhotoToPerson()`, `listRoster()`, `stripRosterPersonNotes()` | Persists `photos` row, **hard-deletes all previous photos** for that `personId` (DB + R2), strips `people.notes` | Enforces a 1-photo-per-person invariant. `people.notes` is never populated (`addPerson` sets `notes: null`) or read. |
| `src/lib/storage.ts` | `saveReferencePhoto()`, `saveLocationReference()` | `sharp(buffer, { failOn: "none" }).rotate()` → format check (`jpeg/png/webp/heif`) → resize if `> 2048px` (`fit: "inside"`) → JPEG `quality: 88, mozjpeg: true` → strip EXIF → R2 `uploads/<personId>/<nanoid10>.jpg` | Causes **double JPEG compression** when preceded by `FaceCropDialog` (`0.92` → `0.88`). No minimum resolution check, no face-centered crop, no aspect standardization. |

---

### Stage 2: Reference Selection, Ordering & Preservation

| File | Function / Symbol | Responsibility | Exact Data Flow & Quirks |
|---|---|---|---|
| `src/components/studio/ThemeBoard.tsx` | `buildSubjectIdsPayload()`, `executeShoot()`, `executeCardShoot()` | Sends `POST /api/generate` with `themeId`, `themeIds`, `subjectIds`, `wardrobeNote`, `cardText`, `aspectOverride`, `locationReferencePath`, `cardArtStyles`, admin overrides | `buildSubjectIdsPayload()` returns `undefined` when all roster members are selected, or an array in roster order when a subset is selected. |
| `src/lib/generate-queries.ts` | `loadRosterAsSubjects()` | Loads `people` (`orderBy asc(createdAt)`) + latest `photo` per person (`uploads/<personId>/<fileName>`) | Always returns `referencePaths` of length `0` or `1`. Drops `notes`. Max subjects: `MAX_SHOT_SUBJECTS = 8` (`src/lib/generation-limits.ts`); UI warns at `> 5`. |
| `src/lib/generate-queries.ts` | `startGeneration()` (`lines 289–316`) | Resolves `effectiveRoster` vs `referenceRoster`, validates `vibe-reference` image count limits (`14` for `nanobanana`/`nano-banana-pro`, `10` for all others) | **Ordering divergence:** `referenceRoster` is re-sorted to `parsed.subjectIds` order *only* when `generationMethod === "vibe-reference"`. `subjectSnapshot` saves `referenceRoster`. |
| `src/lib/vibe-reference.ts` | `buildReferenceOutputInputs()`, `validateReferenceInputs()`, `referenceInputUrls()` | Builds 4 `ReferenceOutputInput` records with `imageKeys: [demo.key, ...selfieKeys]` from `generation-demo-manifest.json` | Checks R2 existence for all keys and HTTP HEAD reachability of demo URLs for Replicate models. |
| `src/lib/generate-queries.ts` | `preserveReferenceSelfies()` | Copies selfies to `generations/<id>/references/subject-<1..N>.<ext>` | **Called only for Replicate `vibe-reference`.** Replicate `current-prompt` does NOT copy selfies—retries and refines break if the user replaces/deletes a roster photo. |
| `src/lib/openai/jobs.ts` | `enqueueOpenAIJobs()` | Deduplicates all `imageKeys` across the 4 slots, copies each to `generations/<id>/references/openai-<0..M>.<ext>`, inserts 4 `image_jobs` rows atomically | Preserves references for both `current-prompt` and `vibe-reference` on direct OpenAI. |
| `src/lib/replicate/generate.ts` | `buildReferenceUrls()` | Flattens `subjects.flatMap(s => s.referencePaths)` + optional `locationReferencePath` into `publicUrl()` strings | **Appends `locationReferencePath` as image N+1 without updating the prompt.** |

---

### Stage 3: Prompt Assembly & 4-Variant Generation

FamilyShoot has **two completely separate prompt pipelines** depending on `generationMethod` (`src/lib/generation-method.ts`):

#### Path A: `current-prompt` (Default for all users; mandatory for cards & custom vibes)

1. **Theme & Slot Planning (`src/lib/generate-queries.ts`, `src/lib/vibe-selection-plan.ts`, `src/lib/themes.ts`):**
   - `buildVibeSelectionPlan()` expands 1–4 selected `themeIds` into 4 slots (`VARIANT_COUNT = 4`). Selecting 1 theme repeats it 4 times; selecting 2–3 auto-fills remaining slots from the catalog.
   - `withAspectRatioOverride()` rewrites the aspect token inside `theme.spec.assetType` if `aspectOverride` is set.
   - Custom vibes synthesize a `Theme` via `buildCustomTheme()` with `spec.composition = CUSTOM_SCENE_COMPOSITION_DIRECTIVE`.
2. **Base Prompt Composition (`src/lib/prompts.ts:buildGenerationPrompt`):**
   - Emits 12–15 newline-separated sections:
     1. `spec.assetType`
     2. `Scene:` (`spec.scene ?? theme.blurb + spec.lighting`)
     3. `Style:` (`spec.style`)
     4. `Camera and framing:` (`spec.camera`)
     5. `Lighting:` (`spec.lighting`)
     6. `Subjects: exactly <N> subjects only: <adults>, <children> and <pets>.` (`buildSubjectLine`)
     7. `Composition anchor:` (`spec.composition` or generic delegate to variant composition mode)
     8. `Reference identity map:` (`getReferenceMap`) — maps `reference image 1 is adult 1, reference image 2 is child 1, ...` (**drops `subject.name`**, uses `petLabel()` regex on pet names for `cat`/`dog`/`pet`). Appends: *"Preserve facial structure, age cues, skin tone, hair, and recognizable facial features only."*
     9. `buildRosterDirective()` — pet-as-animal rules, single-subject reinterpretation, background-people ban.
     10. `buildHardConstraints()` — anatomy, adult-child height differences, no duplicates/reflections.
     11. `Safety:` + `FAMILY_POSITIVE_DIRECTIVE`
     12. Optional `Wardrobe and mood note:`
     13. Optional `buildCardTextDirective()`
     14. `Aspect ratio: <ratio>.`
   - `selectedCastLanguage()` rewrites `family` → `group`, `everyone` → `the subjects`, `selected cast` → `subjects`.
   - **Gap:** `locationReferencePath` is never mentioned anywhere in `buildGenerationPrompt()`.
3. **4-Variant Expansion (`src/lib/generate-queries.ts:buildLaunchVariationPrompts` → `src/lib/theme-variations.ts:getThemeVariationPrompts`):**
   - Fetches 4 theme-specific variation strings (or category defaults). For cards, wraps each with `buildCardVariationPrompt()` (Slot 1–4 layout commands + `CardArtStyle` directive).
4. **Variant Wrapping (`src/lib/replicate/generate.ts:buildVariantPrompt`):**
   - Called for **both** Replicate and direct OpenAI (via `buildGenerationPredictionPrompts()`).
   - **Custom scenes** (matched by exact line `Composition anchor: ${CUSTOM_SCENE_COMPOSITION_DIRECTIVE}`) branch to `buildCustomVariantPrompt()`, which keeps `basePrompt` first and appends light variation guidance without overriding expressions or lens/crop.
   - **Built-in themes & cards** are wrapped in this exact order:
     1. `Variant composition mode:` — generated by `getCompositionMode()` (keyword-matched against the variation prompt, falling back to 4 lanes: `environmentalMode` → `medium anchored` → `medium-full story` → `closePortraitMode`) + `tuneCompositionMode()` based on `getScenePressure()` (`low` / `medium` / `high` / `very-high`). Declares itself *"the source of truth for crop, camera distance, subject scale, lens feel, spacing, and environment priority."*
     2. `Shot detail:` — the variation prompt after `stripCompositionLanguage()`, which strips crop words AND strips `"readable faces"`, `"faces readable"`, `"without overlap"`.
     3. `Base scene and identity:` — the entire `basePrompt` (which still contains `Camera and framing: <theme.spec.camera>`, potentially conflicting with `Variant composition mode`!).
     4. `Expression override:` — explicitly instructs: *"Do not preserve the exact expression, smile shape, eyebrow tension, mouth shape, selfie emotion, or facial pose from the reference images."*
     5. `Scene-driven expressions:` — `expressionFlexibility=high; expressionIntensity=...` + keyword-matched mood directive.

#### Path B: `vibe-reference` (Built-in portrait vibes only; admin-selectable or via `app_settings`)

- Bypasses `prompts.ts`, `theme-variations.ts`, and `buildVariantPrompt()` entirely.
- `src/lib/vibe-reference.ts:buildReferencePrompt()` emits a compact 5-sentence prompt:
  - Maps `image 1` as medium/style/arrangement demo (`generation-demo-manifest.json`).
  - Maps `image 2..N+1` with **both name and role**: `image 2: Alice (adult); image 3: Max (child)`.
  - Appends `demo.direction` and optional `wardrobeNote`.
- Executed with `exactPrompt: true` on Replicate, and verbatim as `input.prompt` on direct OpenAI.
- **Architectural gap:** When 1 theme is selected, all 4 slots receive the **exact same `prompt` and `imageKeys`** (no per-slot pose/framing variation).

---

## Provider Payload & Parity Comparison

### Configured Models (`src/lib/replicate/models.ts`)

| Model ID | Provider | Endpoint / Slug | Image Param | Max Refs | Quality / Res | Output Format | Moderation / Safety |
|---|---|---|---|---|---|---|---|
| `flux-3-image` | Replicate | `black-forest-labs/flux-3-image` | `images: string[]` | 10 (enforced) | `resolution: "1k"`, `grounding: false` | `"jpg"` | Model default |
| `nanobanana` | Replicate | `google/nano-banana-2` | `image_input: string[]` | 14 (vibe-ref) | `resolution: "1K"` | `"jpg"` | Model default |
| `nano-banana-3` | Replicate | `google/nano-banana-3` | `image_input: string[]` | 10 (vibe-ref) | `resolution: "1K"` | `"jpg"` | Model default |
| `nano-banana-pro` | Replicate | `google/nano-banana-pro` | `image_input: string[]` | 14 (vibe-ref) | `resolution: "2K"` | `"jpg"` | `safety_filter_level: "block_only_high"` |
| `gpt-image-2` (DB default) | Replicate | `openai/gpt-image-2` | `input_images: string[]` | 10 (vibe-ref) | `quality: "medium"` | `"jpeg"` | `moderation: "low"` |
| `gpt-image-2-high` | Replicate | `openai/gpt-image-2` | `input_images: string[]` | 10 (vibe-ref) | `quality: "high"` | `"jpeg"` | `moderation: "low"` |
| `gpt-image-2.5-flare` | Replicate | `openai/gpt-image-2.5-flare` | `input_images: string[]` | 10 (vibe-ref) | `quality: "high"` | `"jpeg"` | `moderation: "low"` |
| `gpt-image-2.5-sunburst` | Replicate | `openai/gpt-image-2.5-sunburst` | `input_images: string[]` | 10 (vibe-ref) | `quality: "high"` | `"jpeg"` | `moderation: "low"` |
| `openai-sunburst-medium` | Direct OpenAI | `POST /v1/images/edits` (`gpt-image-2.5-sunburst`) | `image[]` (Blob) | 10 (Zod) | `quality: "medium"` (locked) | `"png"` (locked) | `moderation: "low"` (locked) |
| `openai-flare-medium` | Direct OpenAI | `POST /v1/images/edits` (`gpt-image-2.5-flare`) | `image[]` (Blob) | 10 (Zod) | `quality: "medium"` (locked) | `"png"` (locked) | `moderation: "low"` (locked) |

> **Note on OpenAI `input_fidelity`:** `src/lib/openai/images.ts` does **not** send `input_fidelity` (e.g., `"high"`) on `/v1/images/edits` requests, and `src/lib/openai/image-input.ts` hard-locks `quality: z.literal("medium")`. Whether `gpt-image-2.5-sunburst` / `gpt-image-2.5-flare` accept `input_fidelity` on `/v1/images/edits` should be verified during Phase 1 diagnostics.

### Parity Matrix: Replicate (`current-prompt`) vs Replicate (`vibe-reference`) vs Direct OpenAI

| Dimension | Replicate `current-prompt` | Replicate `vibe-reference` | Direct OpenAI (`current-prompt` or `vibe-reference`) |
|---|---|---|---|
| **Reference transport** | Public R2 URLs (`publicUrl`) | Public R2 URLs (`publicUrl`) | Private R2 bytes (`readStoredImage`) → `FormData` `image[]` Blobs |
| **Reference snapshotting** | **None** (uses live `uploads/` keys) | Copied to `generations/<id>/references/subject-N` | Copied to `generations/<id>/references/openai-N` |
| **Image 1** | Subject 1 selfie | Versioned theme demo (`generation-demo-manifest.json`) | Subject 1 selfie (`current-prompt`) or theme demo (`vibe-reference`) |
| **Subject order** | `people.createdAt` asc | `parsed.subjectIds` order | `people.createdAt` (`current-prompt`) / `subjectIds` (`vibe-reference`) |
| **Prompt builder** | `buildGenerationPrompt` → `buildVariantPrompt` | `buildReferencePrompt` (`exactPrompt: true`) | Same as Replicate for whichever `generationMethod` is active |
| **4-variant diversity** | 4 theme variations + composition modes | **Identical across all 4 slots** (for 1 theme) | Same as Replicate for whichever `generationMethod` is active |
| **Job execution** | 4 async Replicate predictions; polled via `GET /api/generate/[id]` | Same | 4 rows in `image_jobs`; run via Next.js `after()` + `/api/admin/openai-jobs` sweep |
| **Auto-retry on failure** | 1 retry per slot (`retrySlot`) | 1 retry per slot from `generations.referenceInputs` | **0 retries** (deliberate, avoids duplicate paid calls) |
| **Credit refund rule** | Refund only if **0 of 4** succeed | Refund only if **0 of 4** succeed | Refund if **< 4** succeed (keeps partial results) |
| **Refine (`src/lib/refine-queries.ts`)** | Re-runs `createSinglePrediction` with `generation.prompt` + `buildRegenerationGuidance` + live `uploads/` URLs | **Broken parity:** ignores `generationMethod`, `referenceInputs`, and `slot.basePrompt`; falls back to `current-prompt` path | Loads exact saved `image_jobs.input` (preserves copied keys, demo, exact prompt) and appends `buildRegenerationGuidance` |

---

## Integration Seams & Protected Contracts for the Roadmapper

### Contracts That Must NOT Break
1. **Credit Ledger & Free Preview Lock (`src/lib/generate-queries.ts`):**
   - `createGenerationRecord()` uses `pg_advisory_xact_lock(hashtext(userId))`, FIFO `resolvePackTierForNextCredit()`, `credit_usages` insert, and `generations_user_free_preview_once_idx`.
   - `markGenerationErrorAndRefundCredit()` and `settleOpenAIGeneration()` govern credit refunds.
   - **Rule:** All reference-prep and prompt-assembly changes must run *before* `createGenerationRecord()` (so validation failures never touch credits) or cleanly inside provider request builders.
2. **Studio UI & API Contracts:**
   - Upload flow: `POST /api/upload/sign` → direct R2 PUT → `POST /api/upload/finalize` returning `{ photo }`.
   - Generation flow: `POST /api/generate` returning `{ generationId }`, `GET /api/generate/[id]` returning `{ generation, images, isPreview }`.
   - Admin prompt inspection: `POST /api/admin/generation-prompts` (`previewGenerationPrompts`) returns `{ prompts: string[4], generationMethod }` and `PROMPT_DEBUG_ONLY=1` logs final prompts without calling providers or spending credits.
3. **Persisted Job Schemas (Backward Compatibility):**
   - `image_jobs.input` (`OpenAIImageInput`, `version: 1`) — any new fields (e.g. `inputFidelity`, `quality` enum widening) must be optional with defaults so in-flight or historical rows used by `refineImage` still parse.
   - `generations.referenceInputs` (`ReferenceOutputInput`, `version: 1`) and `generations.replicatePredictionIds` (`PredictionSlot[]`) — keep additive/optional.

### Clean Diagnostic & Fix Seams (Recommended Sequencing)

1. **Seam A — Offline / Zero-Cost Prompt & Payload Diagnostics:**
   - Leverage `previewGenerationPrompts()` and `PROMPT_DEBUG_ONLY` to inspect exact prompts across `current-prompt` and `vibe-reference` for 1-subject, multi-subject, child, pet, and custom+location shoots.
2. **Seam B — Reference Input & Crop Hygiene (Client + Server):**
   - `src/components/studio/FaceCropDialog.tsx`: prevent letterbox zoom-out (`MIN_ZOOM >= 1.0`), raise or avoid lossy double-encode (e.g., export PNG or high-quality JPEG / single server re-encode), guide tighter head-and-shoulders framing.
   - `src/components/studio/BulkAddPeopleDialog.tsx`: either route through crop review or enforce server-side framing/quality checks.
   - `src/lib/storage.ts:saveReferencePhoto` & `src/app/api/upload/finalize/route.ts`: add resolution-floor validation, preserve quality without double-lossy compression, and optionally expose quality warnings without breaking `{ photo }` response shape.
3. **Seam C — Reference Preservation, Ordering & Parity:**
   - `src/lib/generate-queries.ts`: snapshot selfies to `generations/<id>/references/` for Replicate `current-prompt` too; unify `effectiveRoster` vs `referenceRoster` ordering.
   - `src/lib/prompts.ts`: explicitly map `locationReferencePath` when present (e.g., `"reference image N+1 is the location/environment reference only, not a subject"`).
   - `src/lib/refine-queries.ts`: fix Replicate refine to honor `generationMethod === "vibe-reference"`, `referenceInputs`, and per-slot `basePrompt`.
4. **Seam D — Prompt Engineering & Identity Fidelity:**
   - `src/lib/prompts.ts`: include subject names in `getReferenceMap`, strengthen identity-anchoring language, eliminate contradictions between `theme.spec.camera` and `Variant composition mode`.
   - `src/lib/replicate/generate.ts:buildVariantPrompt`: soften or remove the destructive `Expression override` clause, stop `stripCompositionLanguage` from deleting `"readable faces"` / `"without overlap"`, and raise minimum face scale in wide/environmental modes.
   - `src/lib/vibe-reference.ts`: add per-slot variation to `buildReferenceOutputInputs` and mitigate image-1 demo face bleeding.
5. **Seam E — Provider Parameter Tuning (Within Existing Models):**
   - `src/lib/openai/image-input.ts` & `src/lib/openai/images.ts`: test and optionally enable `input_fidelity` and configurable `quality` on direct OpenAI (`gpt-image-2.5-sunburst` / `gpt-image-2.5-flare`) while keeping `version: 1` backward-compatible.
   - `src/lib/replicate/generate.ts:createSinglePrediction`: verify optimal per-model parameters (`resolution`, `quality`, `output_format`) across Replicate GPT Image, Nano Banana, and FLUX 3.

---

## Sources

All findings verified directly from workspace source files:
- Upload & crop: `src/components/studio/FaceCropDialog.tsx`, `src/components/studio/BulkAddPeopleDialog.tsx`, `src/lib/upload-client.ts`, `src/app/api/upload/sign/route.ts`, `src/app/api/upload/finalize/route.ts`, `src/lib/roster-queries.ts`, `src/lib/storage.ts`
- Orchestration & references: `src/components/studio/ThemeBoard.tsx`, `src/components/studio/SubjectPicker.tsx`, `src/lib/generate-queries.ts`, `src/lib/vibe-reference.ts`, `src/lib/generation-demo-manifest.json`, `src/lib/generation-method.ts`, `src/lib/vibe-selection-plan.ts`, `src/lib/generation-limits.ts`
- Prompts & variations: `src/lib/prompts.ts`, `src/lib/themes.ts`, `src/lib/theme-variations.ts`, `src/lib/refine-queries.ts`
- Providers & schema: `src/lib/replicate/models.ts`, `src/lib/replicate/generate.ts`, `src/lib/replicate/client.ts`, `src/lib/openai/image-input.ts`, `src/lib/openai/images.ts`, `src/lib/openai/jobs.ts`, `db/schema.ts`
