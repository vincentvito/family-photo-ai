---
phase: 01-reference-input-crop-hygiene
plan: 01
subsystem: reference-upload-pipeline
tags: [sharp, srgb, exif, crop-math, validation, r2]
requires: []
provides:
  - "Shared pure 4:5 cover-fit crop geometry and 256px/512px resolution assessment helpers (src/lib/reference-crop.ts)"
  - "Hardened server-side reference normalization: EXIF rotation baking, Display P3 -> sRGB 16-bit pipeline, EXIF/ICC stripping, 256x256 resolution floor, single mozjpeg quality-90 encode (src/lib/storage.ts)"
  - "HTTP 400 mapping for ReferenceImageValidationError in POST /api/upload/finalize while preserving { photo } success contract and after() temp-object cleanup"
  - "Fast offline Sharp + crop-math automated test suite (tests/reference-photo-hygiene.test.ts)"
affects:
  - 01-02-PLAN.md (FaceCropDialog & BulkAddPeopleDialog consume src/lib/reference-crop.ts)
tech-stack:
  added: []
  patterns:
    - "Pure browser+server crop geometry module with zero DOM/Node dependencies"
    - "Typed ReferenceImageValidationError (statusCode = 400) mapped cleanly at route boundary"
    - "Sharp 0.35.6 .rotate().pipelineColorspace('rgb16').toColorspace('srgb').jpeg({ quality: 90, mozjpeg: true }) with omitted .withMetadata() to strip EXIF and source ICC profiles"
key-files:
  created:
    - src/lib/reference-crop.ts
    - tests/reference-photo-hygiene.test.ts
  modified:
    - src/lib/storage.ts
    - src/app/api/upload/finalize/route.ts
key-decisions:
  - "Normalized -0 pan coordinates to +0 in clampCropPan() so strict equality checks and serialized coordinates are clean"
  - "Imported sharp's Metadata type explicitly (import sharp, { type Metadata } from 'sharp') for strict TypeScript compatibility"
requirements-completed:
  - REF-04
  - REF-05
metrics:
  duration: "~3 minutes"
  completed: "2026-12-10"
status: complete
---

# Phase 1 Plan 01: Reference Input & Crop Hygiene (Server Normalization & Shared Crop Math) Summary

Implemented shared cover-fit 4:5 crop geometry and hardened server-side reference photo normalization with EXIF baking, Display P3-to-sRGB conversion, 256×256px minimum resolution enforcement, and HTTP 400 error mapping.

## What Was Built

1. **Shared Cover-Fit Crop & Resolution Module (`src/lib/reference-crop.ts`)**
   - Exported canonical constants: `OUTPUT_WIDTH = 1024`, `OUTPUT_HEIGHT = 1280`, `CROP_ASPECT_RATIO = 0.8`, `MIN_CROP_ZOOM = 1`, `MAX_CROP_ZOOM = 3`, `DEFAULT_CROP_ZOOM = 1.08`, `MIN_REFERENCE_DIMENSION = 256`, `RECOMMENDED_REFERENCE_DIMENSION = 512`, and `SERVER_TOO_SMALL_ERROR`.
   - Implemented `computeCropMetrics()`, `clampCropPan()`, `computeCropSourceRect()`, and `assessReferenceResolution()` enforcing letterbox-free cover-fit scaling (`zoom >= 1.0`) and `< 256px` (`too-small`) / `256–511px` (`low-res`) / `>= 512px` (`ok`) thresholds.

2. **Server-Side Reference Photo Normalization (`src/lib/storage.ts`)**
   - Exported `ReferenceImageValidationError` (`statusCode = 400`) and updated `assertSupportedFormat()` to throw it instead of generic `Error`.
   - Exported `normalizeReferencePhotoBuffer(buffer)` which:
     - Decodes metadata via `sharp(buffer, { failOn: "none" }).metadata()`, rejecting unreadable/corrupt buffers and unsupported formats (e.g. GIF) with `ReferenceImageValidationError`.
     - Computes oriented dimensions (swapping width/height for EXIF orientations 5–8) and rejects `< 256×256px` images with `SERVER_TOO_SMALL_ERROR`.
     - Bakes EXIF orientation via `.rotate()`, downscales images with oriented edge `> 2048px` via `fit: "inside", withoutEnlargement: true`, converts wide-gamut profiles (such as Display P3) via `.pipelineColorspace("rgb16").toColorspace("srgb")`, and performs a single `.jpeg({ quality: 90, mozjpeg: true })` encode without `.withMetadata(...)` so EXIF GPS/orientation tags and source ICC profiles are stripped.
   - Updated `saveReferencePhoto()` to delegate to `normalizeReferencePhotoBuffer()` while preserving its `{ fileName, relativePath, width, height }` return contract.

3. **Upload Finalize HTTP 400 Mapping (`src/app/api/upload/finalize/route.ts`)**
   - Mapped `instanceof ReferenceImageValidationError` to HTTP `400` `{ error: err.message }` while keeping `after(() => deleteStoredImage(tempKey).catch(() => {}))`, auth/rate-limit/size guards, `{ photo }` success response, and HTTP 500 fallback unchanged.

4. **Automated Hygiene & Crop Math Test Suite (`tests/reference-photo-hygiene.test.ts`)**
   - Added 10 tests covering cover-fit zoom clamping, letterbox-free pan clamping across extreme aspect ratios (`3:1`, `1:3`, `4:5`), `256px`/`512px` resolution classification, EXIF orientation-6 baking (`768×512 → 512×768`), Display P3→sRGB conversion with stripped EXIF/ICC, corrupt byte rejection, GIF format rejection, oriented `255px` boundary rejection + `256×256` acceptance, and `3000×2400 → 2048×1638` downscaling.

## Verification Results

- `node --import tsx --test tests/reference-photo-hygiene.test.ts tests/preview-watermark.test.ts`: **11/11 passed** (0 failures, ~331ms).
- `npx tsc --noEmit`: **Passed** (0 errors).
- `npx eslint src/lib/reference-crop.ts src/lib/storage.ts src/app/api/upload/finalize/route.ts tests/reference-photo-hygiene.test.ts`: **Passed** (0 errors, 0 warnings).
- `npm run lint`: **Passed** (0 errors; 4 pre-existing unrelated `@next/next/no-location-assign-relative-destination` warnings in admin/billing files).
- `npx prettier --check src/lib/reference-crop.ts src/lib/storage.ts src/app/api/upload/finalize/route.ts tests/reference-photo-hygiene.test.ts`: **Passed**.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Normalized `-0` pan values to `+0` in `clampCropPan()`**
- **Found during:** Task 1 (TDD tracer test)
- **Issue:** When an image matched the stage width/height exactly (`baseX === 0`), `-metrics.baseX` produced `-0`, failing strict equality against `0`.
- **Fix:** Normalized `rawX === 0 ? 0 : rawX` and `rawY === 0 ? 0 : rawY` in `src/lib/reference-crop.ts`.

**2. [Rule 3 - Blocking] Explicit `Metadata` type import from `sharp`**
- **Found during:** Task 2 (`npx tsc --noEmit`)
- **Issue:** `sharp.Metadata` failed strict TypeScript check (`TS2503: Cannot find namespace 'sharp'`).
- **Fix:** Changed import in `src/lib/storage.ts` to `import sharp, { type Metadata } from "sharp"`.

## Git Commit Note

`git config user.name` and `git config user.email` are unset in this environment (and HEAD is on `main`), so per execution instructions no git commits were fabricated. All 4 files are cleanly verified in the working tree.

## Known Stubs

None.

## Self-Check: PASSED

- `src/lib/reference-crop.ts`: FOUND
- `src/lib/storage.ts`: FOUND
- `src/app/api/upload/finalize/route.ts`: FOUND
- `tests/reference-photo-hygiene.test.ts`: FOUND
- Automated tests, TypeScript check, ESLint, and Prettier checks: ALL PASSED
