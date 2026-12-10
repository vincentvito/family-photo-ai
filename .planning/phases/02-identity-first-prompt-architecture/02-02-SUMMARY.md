---
phase: 02-identity-first-prompt-architecture
plan: 02
subsystem: roster-notes-and-studio-ui
tags:
  - roster
  - people-notes
  - validation
  - studio-ui
  - accessibility
  - prmt-06
requires:
  - phase: 01-reference-input-crop-hygiene
    provides: Guided Framing Gate in BulkAddPeopleDialog and FaceCropDialog
provides:
  - Optional sanitized people.notes (max 120 chars) across roster constants, Zod schemas, and Drizzle queries
  - Role-adaptive Age/Features and Species/Breed UI across AddPersonDialog, EditPersonDialog, PersonCard, and BulkAddPeopleDialog
  - Unit, PGlite DB integration, and jsdom React Testing Library test coverage for PRMT-06 and all 8 UI Considerations
affects:
  - src/lib/roster-constants.ts
  - src/lib/roster-validation.ts
  - src/lib/roster-queries.ts
  - src/components/studio/AddPersonDialog.tsx
  - src/components/studio/EditPersonDialog.tsx
  - src/components/studio/PersonCard.tsx
  - src/components/studio/BulkAddPeopleDialog.tsx
tech-stack:
  added: []
  patterns:
    - Shared Zod notes normalization (whitespace collapse, ASCII control-char stripping, empty-to-null coercion, 120-char cap)
    - Non-destructive role-adaptive form copy with live character counter and coral-deep >=110 warning
    - jsdom pre-React DOM bootstrap in node:test before dynamic testing-library import
key-files:
  created:
    - tests/roster-notes-dialogs.test.ts
  modified:
    - src/lib/roster-constants.ts
    - src/lib/roster-validation.ts
    - src/lib/roster-queries.ts
    - src/components/studio/AddPersonDialog.tsx
    - src/components/studio/EditPersonDialog.tsx
    - src/components/studio/PersonCard.tsx
    - src/components/studio/BulkAddPeopleDialog.tsx
    - tests/roster-notes.test.ts
decisions:
  - Exported ROSTER_NOTES_TOO_LONG_MESSAGE and rosterNotesFieldSchema from src/lib/roster-validation.ts so API routes, Drizzle query helpers, and Studio dialogs share the exact 02-UI-SPEC.md validation contract.
  - Replaced internal newlines/tabs with spaces before stripping remaining ASCII control characters (\u0000-\u001f, \u007f) so multi-line pasted notes collapse cleanly into single-space phrases without concatenating adjacent words.
metrics:
  completed: "2026-12-10"
  tasks: 3
  files: 9
status: complete
---

# Phase 2 Plan 02: Roster Notes & Studio UI Summary

Re-enabled optional, sanitized `people.notes` (120-char max) end-to-end across roster validation, Drizzle persistence, and all four Studio roster components per `02-UI-SPEC.md`.

## What Was Built

### Task 1 (Tracer): Roster Constants, Zod Validation & Drizzle Persistence
- **`src/lib/roster-constants.ts`**: Added `export const ROSTER_NOTES_MAX_LENGTH = 120;`.
- **`src/lib/roster-validation.ts`**: Added `ROSTER_NOTES_TOO_LONG_MESSAGE` and `rosterNotesFieldSchema` (optional/nullable string normalization: collapses `\r\n\t` and whitespace to single spaces, strips ASCII control characters `\u0000-\u001f` and `\u007f`, trims, validates `<= 120` chars with the exact `02-UI-SPEC.md` copy, and coerces empty trimmed strings to `null`). Wired `notes: rosterNotesFieldSchema` into both `rosterCreateBodySchema` and `rosterPatchBodySchema` while keeping `.strict()`.
- **`src/lib/roster-queries.ts`**: Updated `RosterPerson = Person`, removed `stripRosterPersonNotes` so `listRoster()` returns `person.notes`, and updated `addPerson()` and `updatePerson()` to validate and persist `notes` (preserving existing `notes` when omitted on PATCH and clearing to `null` when explicitly passed `null` or blank). Confirmed `POST /api/roster/people` and `PATCH /api/roster/people/[id]` already spread `...parsed.data` without changing `{ roster }`, `{ person }`, or `{ ok: true }` response shapes.
- **`tests/roster-notes.test.ts`**: Replaced legacy note-rejection assertions with unit tests for normalization/limits/strictness and a PGlite DB integration test covering create → list → update → omit-notes update → clear-to-null round-trip.

### Task 2: Role-Adaptive Studio UI (`02-UI-SPEC.md`)
- **`src/components/studio/AddPersonDialog.tsx`**: Added role-adaptive single-line `Age & distinctive features (optional)` / `Species & breed (optional)` input with `htmlFor`/`aria-describedby`, `maxLength={120}`, live `{n}/120` counter (coral-deep at `>= 110`), Enter-to-submit, non-destructive role switching, disabled controls while `pending`, coral `role="alert"` error surface retaining typed notes, and `{ name, role, notes }` POST submission.
- **`src/components/studio/EditPersonDialog.tsx`**: Initialized `notes` from `person.notes ?? ""`, added identical role-adaptive field and live counter, disabled role buttons while `pending`, sends `notes: notes.trim() || null` on `PATCH /api/roster/people/${person.id}`, and renders coral `role="alert"` errors with `"Could not save changes. Please try again."` fallback without clearing typed notes.
- **`src/components/studio/PersonCard.tsx`**: Added `min-w-0` to the header container and rendered `<p title={person.notes} className="mt-2 truncate text-xs text-[color:var(--color-ink-muted)]">` below the role chip only when `person.notes?.trim()` is non-empty.
- **`src/components/studio/BulkAddPeopleDialog.tsx`**: Added optional per-draft `notes` state, full-width `sm:col-span-4` compact role-adaptive input (`Details (optional)` / `Species & breed (optional)`) with `{n}/120` counter, 120-char validation in `invalidMessage`, and `notes: draft.notes.trim() || null` in each `POST /api/roster/people` payload.

### Task 3: Studio Dialog DOM Test Suite
- **`tests/roster-notes-dialogs.test.ts`**: Added jsdom + React Testing Library tests covering `AddPersonDialog`, `EditPersonDialog`, `PersonCard`, and `BulkAddPeopleDialog` across all 8 UI Considerations (empty, loading/disabled, error retention, populated, partial/non-destructive role switch, overflow, zero-one-many, and 120-char long-text truncation).

## Verification Results

All automated checks passed cleanly:
- `node --import tsx --test tests/roster-notes.test.ts tests/roster-notes-dialogs.test.ts tests/reference-crop-dialogs.test.ts`: **13 passed, 0 failed** (4 roster-notes, 4 roster-notes-dialogs, 5 reference-crop-dialogs).
- `npx tsc --noEmit`: **0 errors**.
- `npx eslint` on all 9 modified/created files: **0 errors, 0 warnings**.
- `npx prettier --check` on all 9 modified/created files: **All matched files use Prettier code style**.

## Deviations from Plan

- **Git commits skipped (environment constraint)**: `git user.name` and `user.email` are unset in this environment; per execution instructions, no git identity was fabricated and all changes are left cleanly verified in the working tree.
- **jsdom bootstrap in `tests/roster-notes-dialogs.test.ts`**: Initialized `JSDOM` globals inside `before()` prior to dynamically importing `@testing-library/react` so React 19's `isEventSupported("input")` detects jsdom `oninput` support instead of falling back to the IE `attachEvent` polyfill on text input `fireEvent.change`.

## Threat Model Mitigations Verified

- **T-02-03**: `.strict()` object validation, ASCII control-char stripping, whitespace collapsing, and 120-char cap enforced in `src/lib/roster-validation.ts` and `src/lib/roster-queries.ts`.
- **T-02-04**: `person.notes` rendered exclusively via React text interpolation and `title` prop with `maxLength={120}` and `truncate` inside `min-w-0`.
- **T-02-02-SC**: Zero new packages added.

## Known Stubs

None.

## Self-Check: PASSED

- Verified all 9 modified/created files exist on disk and pass `node --test`, `tsc --noEmit`, `eslint`, and `prettier --check`.
