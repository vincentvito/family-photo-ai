---
phase: 01-reference-input-crop-hygiene
plan: 02
subsystem: studio-reference-dialogs
tags: [react, face-crop, bulk-upload, ui-spec, resolution-guard, png-export, jsdom]
requires:
  - 01-01-PLAN.md (src/lib/reference-crop.ts shared crop math & resolution thresholds)
provides:
  - "Cover-fit 4:5 FaceCropDialog with MIN_CROP_ZOOM = 1.0, zero letterbox fill, dashed head-and-shoulders framing guide, live <512px/<256px resolution feedback, primary coral 'Use crop' CTA, and lossless PNG export (src/components/studio/FaceCropDialog.tsx)"
  - "Guided Framing Gate in BulkAddPeopleDialog with natural dimension probing, 80x100px 4:5 object-cover thumbnails, <256px 'Too small' blocking, 'Needs framing'/'Framed' status pills, and auto-advancing FaceCropDialog flow (src/components/studio/BulkAddPeopleDialog.tsx)"
  - "Automated JSDOM + React Testing Library test suite covering both dialogs (tests/reference-crop-dialogs.test.ts)"
affects:
  - Phase 1 verification and all downstream reference-photo upload flows in Studio
tech-stack:
  added: []
  patterns:
    - "Single-encode client-to-server pipeline: FaceCropDialog exports lossless image/png so server saveReferencePhoto performs the sole JPEG encode"
    - "Guided Framing Gate: BulkAddPeopleDialog routes unframed drafts through FaceCropDialog with allowUseOriginal={false} and auto-advances until all valid drafts are framed"
    - "Object URL lifecycle discipline: every URL.createObjectURL is revoked on crop replacement, draft removal, dialog close, and component unmount"
key-files:
  created:
    - tests/reference-crop-dialogs.test.ts
  modified:
    - src/components/studio/FaceCropDialog.tsx
    - src/components/studio/BulkAddPeopleDialog.tsx
key-decisions:
  - "Preserved existing error message on too-small drafts when users edit draft name or role in BulkAddPeopleDialog so the <256px blocker cannot be accidentally cleared by typing"
  - "Cleared activeCropDraftId if an asynchronous dimension probe classifies an active draft as too-small"
requirements-completed:
  - REF-01
  - REF-02
  - REF-03
  - REF-05
metrics:
  duration: "~4 minutes"
  completed: "2026-12-10"
status: complete
---

# Phase 1 Plan 02: Reference Input & Crop Hygiene (FaceCropDialog & BulkAddPeopleDialog) Summary

Upgraded `FaceCropDialog` to enforce letterbox-free cover-fit (`MIN_CROP_ZOOM = 1.0`) head-and-shoulders framing with live resolution feedback and lossless PNG export, and closed the `BulkAddPeopleDialog` uncropped bypass with dimension probing and a Guided Framing Gate.

## What Was Built

1. **Cover-Fit `FaceCropDialog` (`src/components/studio/FaceCropDialog.tsx`)**
   - Replaced local crop constants/math with shared helpers from `@/lib/reference-crop` (`computeCropMetrics`, `clampCropPan`, `computeCropSourceRect`, `assessReferenceResolution`, `MIN_CROP_ZOOM = 1`, `MAX_CROP_ZOOM = 3`, `DEFAULT_CROP_ZOOM = 1.08`, `OUTPUT_WIDTH = 1024`, `OUTPUT_HEIGHT = 1280`).
   - Added backward-compatible `allowUseOriginal = true` prop (making `onUseOriginal` optional when `allowUseOriginal` is `false`).
   - Removed `#fbf8f3` canvas background `fillRect` painting and switched export to lossless `canvas.toBlob(..., "image/png")` (`<name>-reference-crop.png`) so server-side `saveReferencePhoto()` performs the single JPEG encode.
   - Added non-interactive dashed SVG head-and-shoulders framing guide (`viewBox="0 0 400 500"`, `aria-hidden="true"`), dimmed the 3×3 grid to `border-white/15`, and updated the stage caption to `"Drag and zoom to fit face and shoulders inside the guide."`.
   - Added live resolution feedback: non-blocking butter `role="status"` warning for `256px <= minDim < 512px`, and blocking coral `role="alert"` error disabling `"Use crop"` (and `"Use full photo"` when natural dimensions `< 256px`).
   - Promoted `"Use crop"` to full-width primary `.btn-coral`, demoted `"Use full photo"` to secondary `.btn-ghost btn-sm`, kept `"Choose again"` tertiary, updated preview decode error copy with `role="alert"`, and updated close button to `aria-label="Close dialog"` with `min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0`.

2. **Guided Framing Gate in `BulkAddPeopleDialog` (`src/components/studio/BulkAddPeopleDialog.tsx`)**
   - Extended `PersonDraft` with `cropStatus: "needs-crop" | "cropped" | "too-small"`, `width`, `height`, and `resolutionStatus`.
   - Added browser-safe `probeImageDimensions()` on file selection, classifying drafts via `assessReferenceResolution()`: `< 256px` drafts are flagged `.chip-coral` (`Too small`) with blocking coral error copy, and `256–511px` drafts show a subtle inline butter `role="status"` note (`"Low resolution — results may be less sharp."`).
   - Updated draft thumbnails to clickable `80px × 100px` (`w-20 h-[100px]`, exact 4:5 aspect ratio) `object-cover` buttons in `sm:grid-cols-[80px_minmax(0,1fr)_130px_auto]` rows, with `.chip-butter` (`Needs framing`) + `"Frame photo"` and `.chip-sage` (`Framed`) + `"Re-frame"` actions.
   - Implemented the Guided Framing Gate: while any valid draft is unframed, the sticky footer primary `.btn-coral` CTA reads `"Frame next photo"` and opens `FaceCropDialog` with `allowUseOriginal={false}`, revoking old object URLs and auto-advancing through remaining unframed drafts until all valid drafts are framed, then switching to `"Add people"`. Added defense-in-depth guards in `saveAll()`.
   - Updated empty-state/footer copywriting, `role="alert"` error banners, safe-area footer padding, and `aria-label="Close dialog"` with 44×44px mobile touch target.

3. **Automated Dialog Test Suite (`tests/reference-crop-dialogs.test.ts`)**
   - Added 5 JSDOM + `@testing-library/react` tests verifying:
     1. `FaceCropDialog` `min="1"` zoom floor, dashed head-and-shoulders SVG guide, updated caption, `.btn-coral` `"Use crop"` CTA, and `aria-label="Close dialog"`.
     2. `FaceCropDialog` `400×500` butter `role="status"` warning (CTA enabled) and `200×200` coral `role="alert"` blocker (both `"Use crop"` and `"Use full photo"` disabled).
     3. `FaceCropDialog` `1024×1280` canvas export with `0` `fillRect` calls and `"image/png"` MIME output.
     4. `BulkAddPeopleDialog` Guided Framing Gate (`"Needs framing"` → `"Frame next photo"` → `FaceCropDialog` without `"Use full photo"` → auto-advance → `"Framed"` → `"Add people"` + object URL revocation).
     5. `BulkAddPeopleDialog` `< 256px` `"Too small"` badge, exact coral error copy, disabled `"Add people"`, and recovery after `"Remove"`.

## Verification Results

- `node --import tsx --test tests/reference-crop-dialogs.test.ts tests/reference-photo-hygiene.test.ts`: **15/15 passed** (0 failures, ~595ms).
- `npx tsc --noEmit`: **Passed** (0 errors; all existing `FaceCropDialog` callers compile with zero changes).
- `npx eslint src/components/studio/FaceCropDialog.tsx src/components/studio/BulkAddPeopleDialog.tsx tests/reference-crop-dialogs.test.ts`: **Passed** (0 errors, 0 warnings).
- `npx prettier --check src/components/studio/FaceCropDialog.tsx src/components/studio/BulkAddPeopleDialog.tsx tests/reference-crop-dialogs.test.ts`: **Passed**.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Preserve `< 256px` error when editing name or role in `BulkAddPeopleDialog`**
- **Found during:** Task 2 implementation
- **Issue:** `updateDraft()` previously reset `error: null` unconditionally, which would clear the `"Photo is smaller than 256×256px..."` alert if a user edited the name or role of a too-small draft.
- **Fix:** Preserved `draft.error` when `draft.cropStatus === "too-small"`.

## Git Commit Note

`git config user.name` and `git config user.email` are unset in this environment, so per execution instructions no git commits were fabricated. All modified and created files are cleanly formatted and verified in the working tree.

## Known Stubs

None.

## Self-Check: PASSED

- `src/components/studio/FaceCropDialog.tsx`: FOUND
- `src/components/studio/BulkAddPeopleDialog.tsx`: FOUND
- `tests/reference-crop-dialogs.test.ts`: FOUND
- Automated tests (15/15), TypeScript check, ESLint, and Prettier checks: ALL PASSED
