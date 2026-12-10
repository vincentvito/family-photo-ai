---
phase: 01-reference-input-crop-hygiene
verified: 2026-12-10T11:45:00Z
status: passed
score: 13/13 must-haves verified
covered_files:
  - .planning/phases/01-reference-input-crop-hygiene/01-01-PLAN.md
  - .planning/phases/01-reference-input-crop-hygiene/01-01-SUMMARY.md
  - .planning/phases/01-reference-input-crop-hygiene/01-02-PLAN.md
  - .planning/phases/01-reference-input-crop-hygiene/01-02-SUMMARY.md
  - src/app/api/upload/finalize/route.ts
  - src/components/studio/BulkAddPeopleDialog.tsx
  - src/components/studio/FaceCropDialog.tsx
  - src/lib/reference-crop.ts
  - src/lib/storage.ts
  - tests/reference-crop-dialogs.test.ts
  - tests/reference-photo-hygiene.test.ts
covered_digest: "v4:sha256:bf69fd335612fa6694e8d1b35dbc9e26a1c63cf7f261beceda3e29418ad02851"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 1: Reference Input & Crop Hygiene Verification Report

**Phase Goal:** Users upload clean, cover-fit, sRGB-normalized head-and-shoulders reference photos without letterbox bars, double-JPEG degradation, or uncropped bulk bypasses
**Verified:** 2026-12-10T11:45:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Cropping a reference photo in `FaceCropDialog` enforces `MIN_ZOOM = 1.0` cover-fit framing with a visible head-and-shoulders guide, presents `"Use crop"` as the primary action, and warns when the cropped source resolution is below 512px—never baking `#fbf8f3` cream letterbox bars into uploaded photos (ROADMAP SC 1 / REF-01, REF-02) | ✓ VERIFIED | `src/lib/reference-crop.ts` (`MIN_CROP_ZOOM = 1`, `computeCropMetrics`, `clampCropPan`); `src/components/studio/FaceCropDialog.tsx` (`min={MIN_CROP_ZOOM}`, `data-testid="head-shoulders-guide"`, `.btn-coral` `"Use crop"`, `role="status"` `< 512px` warning, `role="alert"` `< 256px` blocker, zero `fillRect` / `#fbf8f3` canvas fill); verified by `tests/reference-crop-dialogs.test.ts` (Tests 1–3). |
| 2 | Adding people through `BulkAddPeopleDialog` routes uploads through framing/crop review or validation instead of bypassing face framing (ROADMAP SC 2 / REF-03) | ✓ VERIFIED | `src/components/studio/BulkAddPeopleDialog.tsx` initializes all drafts to `cropStatus: "needs-crop"`, probes natural dimensions, blocks `< 256px` drafts as `"Too small"`, gates primary CTA as `"Frame next photo"` opening `FaceCropDialog` (`allowUseOriginal={false}`) with auto-advance until all valid drafts are `"Framed"`, and guards `saveAll()` against unframed or too-small drafts; verified by `tests/reference-crop-dialogs.test.ts` (Tests 4–5). |
| 3 | Server-side `saveReferencePhoto()` bakes EXIF orientation, converts Display P3 wide-gamut images to sRGB without skin-tone shifts, rejects images below 256×256, and eliminates double-lossy JPEG re-encoding between client export and R2 persistence (ROADMAP SC 3 / REF-04, REF-05) | ✓ VERIFIED | `src/lib/storage.ts` (`normalizeReferencePhotoBuffer()` + `saveReferencePhoto()`) checks oriented dimensions against `MIN_REFERENCE_DIMENSION` (256), calls `.rotate()`, `.pipelineColorspace("rgb16").toColorspace("srgb")`, `.jpeg({ quality: 90, mozjpeg: true })` without `.withMetadata()`, and `FaceCropDialog.tsx` exports lossless `"image/png"`; verified by `tests/reference-photo-hygiene.test.ts` and `tests/reference-crop-dialogs.test.ts` (Test 3). |
| 4 | Automated unit tests verify EXIF rotation, Display P3→sRGB conversion, 256px resolution-floor rejection, and letterbox-free crop invariants (ROADMAP SC 4) | ✓ VERIFIED | `tests/reference-photo-hygiene.test.ts` (10 tests) and `tests/reference-crop-dialogs.test.ts` (5 tests) all pass (`15/15`, 0 failures). |
| 5 | `saveReferencePhoto()` throws `ReferenceImageValidationError` with exact copy `'Photo must be at least 256×256px. Choose a larger, clearer photo and try again.'` for undersized images (01-01 Truth 2) | ✓ VERIFIED | `SERVER_TOO_SMALL_ERROR` in `src/lib/reference-crop.ts:12-13`, thrown at `src/lib/storage.ts:128-130`, asserted in `tests/reference-photo-hygiene.test.ts:135-141, 177-210`. |
| 6 | `POST /api/upload/finalize` maps `ReferenceImageValidationError` to HTTP 400 `{ error }` while preserving the `{ photo }` success response shape and `after()` temp-object cleanup (01-01 Truth 4) | ✓ VERIFIED | `src/app/api/upload/finalize/route.ts:75-83` keeps `after(() => deleteStoredImage(tempKey).catch(() => {}))`, returns `NextResponse.json({ photo })` on success, and maps `err instanceof ReferenceImageValidationError` to HTTP `400` `{ error: err.message }`. |
| 7 | Shared pure crop geometry helpers in `src/lib/reference-crop.ts` enforce `MIN_CROP_ZOOM = 1.0` cover-fit scaling with zero letterbox offset and classify `<256px` (`too-small`) vs `<512px` (`low-res`) vs `>=512px` (`ok`) thresholds (01-01 Truth 5) | ✓ VERIFIED | `src/lib/reference-crop.ts:1-148` exports all required constants, types, and pure helpers with zero DOM/Node dependencies; verified across landscape, portrait, square, 3:1, 1:3, and 4:5 ratios in `tests/reference-photo-hygiene.test.ts`. |
| 8 | `FaceCropDialog` exports lossless PNG so server persistence performs the single JPEG encode (01-02 Truth 1) | ✓ VERIFIED | `src/components/studio/FaceCropDialog.tsx:167-174` calls `canvas.toBlob(..., "image/png")` and constructs `${croppedName}-reference-crop.png` with `type: "image/png"`; verified in `tests/reference-crop-dialogs.test.ts:244-274`. |
| 9 | UI state coverage (empty): `BulkAddPeopleDialog` empty draft list renders the dashed dropzone with `'Choose or drop reference photos'` heading, batch slot helper copy, and disabled primary CTA until at least 1 valid photo is added (01-02 Truth 4) | ✓ VERIFIED | `src/components/studio/BulkAddPeopleDialog.tsx:428-478, 635-642` renders the dashed dropzone with exact UI-SPEC empty-state copy and disables `"Add people"` when `drafts.length === 0`. |
| 10 | UI state coverage (loading): `FaceCropDialog` disables zoom slider and `'Use crop'` until `onLoad` supplies natural dimensions and shows `'Processing...'` while busy; `BulkAddPeopleDialog` shows per-row `.chip-butter` `'saving'` pill and disables close/inputs while pending (01-02 Truth 5) | ✓ VERIFIED | `FaceCropDialog.tsx:340, 384-387` (`disabled={!metrics || busy}`, `{busy ? "Processing..." : "Use crop"}`); `BulkAddPeopleDialog.tsx:411, 514, 528, 665-667` (`.chip-butter` `saving` pill, inputs/close disabled when `pending`). |
| 11 | UI state coverage (error & partial): `<256px` crops/images, unsupported types, preview decode failures, and finalize errors render coral `role="alert"` copy and preserve failed bulk rows with `.chip-coral` `'retry'`; `256–511px` crops show non-blocking butter `role="status"` advisory and partial bulk batches display `'{framed} of {total} photos framed'` (01-02 Truth 6) | ✓ VERIFIED | `FaceCropDialog.tsx:346-378` (`role="alert"` and `role="status"` banners); `BulkAddPeopleDialog.tsx:574-615, 671-673` (`role="status"` low-res note, `role="alert"` errors, `.chip-coral` `retry`, `{framedCount} of {validDrafts.length} photos framed`). |
| 12 | UI state coverage (overflow, zero-one-many, long-text): `BulkAddPeopleDialog` truncates `>10` selections with inline coral notice, constrains height to `max-h-[92dvh]` with sticky header/footer, handles `0/1/many` singular-plural copy cleanly, truncates long filenames to `ROSTER_NAME_MAX_LENGTH`, and uses `minmax(0,1fr)` columns (01-02 Truth 7) | ✓ VERIFIED | `BulkAddPeopleDialog.tsx:38-46, 151-156, 340, 393, 475, 485` (`MAX_BULK_PEOPLE = 10`, `max-h-[92dvh]`, `slot`/`slots`, `person`/`people`, `ROSTER_NAME_MAX_LENGTH`, `sm:grid-cols-[80px_minmax(0,1fr)_130px_auto]`). |
| 13 | Accessibility: Icon-only close buttons in both `FaceCropDialog` and `BulkAddPeopleDialog` carry `aria-label="Close dialog"` and a minimum `44×44px` touch target on coarse/mobile viewports (01-02 Truth 8) | ✓ VERIFIED | `FaceCropDialog.tsx:314-315` and `BulkAddPeopleDialog.tsx:412-413` both set `aria-label="Close dialog"` and `min-h-[44px] min-w-[44px] ... sm:min-h-0 sm:min-w-0`; verified in `tests/reference-crop-dialogs.test.ts:183-184, 281-282`. |

**Score:** 13/13 truths verified (0 present, behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `src/lib/reference-crop.ts` | Shared cover-fit 4:5 crop geometry, pan clamping, and 256px/512px resolution assessment helpers | ✓ VERIFIED | Exists (148 lines), substantive, imported and used by `storage.ts`, `FaceCropDialog.tsx`, and `BulkAddPeopleDialog.tsx`. |
| `src/lib/storage.ts` | `ReferenceImageValidationError`, `normalizeReferencePhotoBuffer()`, and hardened `saveReferencePhoto()` | ✓ VERIFIED | Exists (351 lines), substantive, imported by `roster-queries.ts` and `api/upload/finalize/route.ts`. |
| `src/app/api/upload/finalize/route.ts` | HTTP 400 mapping for `ReferenceImageValidationError` preserving `{ photo }` contract | ✓ VERIFIED | Exists (85 lines), substantive, wired to `addPhotoToPerson` and `ReferenceImageValidationError`. |
| `src/components/studio/FaceCropDialog.tsx` | Cover-fit 4:5 head-and-shoulders crop modal with live resolution validation and lossless PNG export | ✓ VERIFIED | Exists (429 lines), substantive, imported and rendered by `AddPersonDialog.tsx`, `EditPersonDialog.tsx`, `PersonCard.tsx`, and `BulkAddPeopleDialog.tsx`. |
| `src/components/studio/BulkAddPeopleDialog.tsx` | Batch roster upload modal with Guided Framing Gate routing all unframed drafts through `FaceCropDialog` | ✓ VERIFIED | Exists (681 lines), substantive, imported and rendered by `RosterPageClient.tsx`. |
| `tests/reference-photo-hygiene.test.ts` | Automated unit tests for EXIF rotation, Display P3→sRGB, 256px floor, and cover-fit crop invariants | ✓ VERIFIED | Exists (291 lines), 10/10 tests pass. |
| `tests/reference-crop-dialogs.test.ts` | Automated DOM/React tests for `FaceCropDialog` and `BulkAddPeopleDialog` | ✓ VERIFIED | Exists (355 lines), 5/5 tests pass. |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `src/lib/storage.ts` | `src/lib/reference-crop.ts` | `MIN_REFERENCE_DIMENSION`, `SERVER_TOO_SMALL_ERROR` import (`@/lib/reference-crop`) | ✓ WIRED | Imported at line 15, enforced at lines 128–130. |
| `src/app/api/upload/finalize/route.ts` | `src/lib/storage.ts` | `instanceof ReferenceImageValidationError` → HTTP 400 | ✓ WIRED | Imported at line 7, caught and mapped to HTTP 400 at lines 79–81. |
| `src/components/studio/FaceCropDialog.tsx` | `src/lib/reference-crop.ts` | `computeCropMetrics`, `clampCropPan`, `computeCropSourceRect`, `assessReferenceResolution`, `MIN_CROP_ZOOM`, `OUTPUT_WIDTH`, `OUTPUT_HEIGHT` | ✓ WIRED | Imported at lines 6–20, used across stage geometry, resolution banners, and canvas export. |
| `src/components/studio/BulkAddPeopleDialog.tsx` | `src/components/studio/FaceCropDialog.tsx` | Guided Framing Gate renders `<FaceCropDialog allowUseOriginal={false} />` | ✓ WIRED | Imported at line 13, rendered at lines 651–659 with auto-advance `handleCropComplete`. |
| `src/components/studio/BulkAddPeopleDialog.tsx` | `src/lib/reference-crop.ts` | `assessReferenceResolution`, `OUTPUT_WIDTH`, `OUTPUT_HEIGHT` | ✓ WIRED | Imported at lines 7–12, used in `addFiles()` dimension probe (line 168) and `handleCropComplete()` (lines 246–247). |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| --- | --- | --- | --- | --- |
| `FaceCropDialog.tsx` | `metrics`, `cropRect`, `cropResolution`, `naturalResolution` | `img.naturalWidth`/`naturalHeight` on `onLoad` + `ResizeObserver` `stageSize` + user `zoom`/`pan` | Yes — computes real source crop rect and exports real canvas PNG `File` | ✓ FLOWING |
| `BulkAddPeopleDialog.tsx` | `drafts` (`cropStatus`, `width`, `height`, `resolutionStatus`, `file`) | Browser `FileList` → `probeImageDimensions()` + `FaceCropDialog` `onCrop(croppedFile)` → `uploadRosterPhoto()` | Yes — flows framed PNG files directly into `/api/roster/people` + presigned R2 upload + `/api/upload/finalize` | ✓ FLOWING |
| `src/lib/storage.ts` | `data`, `width`, `height` | `sharp(buffer).rotate().pipelineColorspace("rgb16").toColorspace("srgb").jpeg({ quality: 90, mozjpeg: true })` | Yes — persists normalized sRGB JPEG bytes to R2 | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Phase 1 hygiene & dialog test suites | `node --import tsx --test tests/reference-photo-hygiene.test.ts tests/reference-crop-dialogs.test.ts` | `15/15 passed` (0 failed, 555ms) | ✓ PASS |
| Full repository test suite | `npm test` | `200 passed, 2 skipped (Windows-only), 0 failed` (202 total, 4.06s) | ✓ PASS |
| Full TypeScript typecheck | `npx tsc --noEmit` | Exit 0 (0 errors) | ✓ PASS |
| ESLint on all Phase 1 files | `npx eslint src/lib/reference-crop.ts src/lib/storage.ts src/app/api/upload/finalize/route.ts src/components/studio/FaceCropDialog.tsx src/components/studio/BulkAddPeopleDialog.tsx tests/reference-photo-hygiene.test.ts tests/reference-crop-dialogs.test.ts` | Exit 0 (0 errors, 0 warnings) | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| `REF-01` | `01-02-PLAN.md` | `FaceCropDialog` enforces `MIN_ZOOM = 1.0` cover-fit cropping so `#fbf8f3` cream letterbox bars can never be baked into uploaded reference photos | ✓ SATISFIED | `MIN_CROP_ZOOM = 1` in `src/lib/reference-crop.ts`, cover-fit `computeCropMetrics`/`clampCropPan`, zero `fillRect` in `FaceCropDialog.tsx`; verified by unit & DOM tests. |
| `REF-02` | `01-02-PLAN.md` | `FaceCropDialog` promotes `"Use crop"` as primary action, displays head-and-shoulders framing guide, and warns when cropped source resolution is below 512px | ✓ SATISFIED | `.btn-coral` `"Use crop"`, dashed SVG guide (`head-shoulders-guide`), `role="status"` `< 512px` banner, `role="alert"` `< 256px` blocker in `FaceCropDialog.tsx`; verified by DOM tests. |
| `REF-03` | `01-02-PLAN.md` | `BulkAddPeopleDialog` no longer bypasses face framing/cropping | ✓ SATISFIED | Guided Framing Gate (`"Needs framing"` → `"Frame next photo"` → `FaceCropDialog` with `allowUseOriginal={false}` → auto-advance → `"Framed"` → `"Add people"`) + `saveAll()` guard in `BulkAddPeopleDialog.tsx`; verified by DOM tests. |
| `REF-04` | `01-01-PLAN.md` | Server-side `saveReferencePhoto()` normalizes EXIF orientation and converts Display P3 to sRGB | ✓ SATISFIED | `normalizeReferencePhotoBuffer()` in `src/lib/storage.ts` uses `.rotate().pipelineColorspace("rgb16").toColorspace("srgb")` and strips EXIF/ICC; verified by Sharp unit tests. |
| `REF-05` | `01-01-PLAN.md`, `01-02-PLAN.md` | Upload pipeline enforces minimum 256×256 resolution floor and eliminates double-lossy JPEG compression | ✓ SATISFIED | Client exports lossless PNG (`FaceCropDialog.tsx`), server enforces oriented `>= 256×256` floor (`storage.ts` + HTTP 400 in `api/upload/finalize/route.ts`) and performs single mozjpeg quality-90 encode; verified by unit & DOM tests. |

Orphaned requirements: **None** (all 5 Phase 1 requirements `REF-01`–`REF-05` are claimed and satisfied).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| --- | --- | --- | --- | --- |
| — | — | None found (`TBD`/`FIXME`/`XXX`/`TODO`/`HACK`/`PLACEHOLDER`/`#fbf8f3` scan returned 0 matches across all 5 implementation files) | — | None |

### Human Verification Required

None required to advance to Phase 2 (per `PROJECT.md` validation mode: code-only verification during implementation; final visual likeness sign-off is performed manually in staging/prod after milestone changes).

### Gaps Summary

No gaps found. All 13 must-have truths, 7 artifacts, 5 key links, 5 requirements (`REF-01`–`REF-05`), and full repository test/typecheck/lint gates passed cleanly.

---

_Verified: 2026-12-10T11:45:00Z_
_Verifier: the agent (gsd-verifier)_
