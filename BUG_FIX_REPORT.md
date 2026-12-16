# BUG FIX REPORT

## Summary
Fixed critical authentication, session, permission, QR/token, and evidence bugs during milestones M0–M5. All fixes include regression tests and were verified against the local PostgreSQL database.

## List of Fixes

### M0 – Engineering Audit
- `docs/ENGINEERING_AUDIT.md`: Created baseline architecture, auth flow, known issues, priorities, audit status.

### M1 – Authentication / Session
- **apiRequest empty-body handling** (`src/lib/api/client.ts`): Added text‑body-first parse so HTTP 200 with empty body (sign‑out) returns `undefined` instead of throwing `SyntaxError: Unexpected end of JSON input`. Unit tests added (`tests/unit/api-client.test.ts`).
- **Sign‑in account‑status enumeration** (`src/app/api/auth/sign-in/email/route.ts`): Removed pre‑password check of banned/suspended status; now verifies credentials first, then evaluates status from the authenticated session and revokes it if the account is blocked. Sign‑out cookie deletion with `Secure` flag over HTTPS (`src/app/api/auth/sign-out/route.ts`).
- **Sign‑out cookie safety** (`src/app/api/auth/sign-out/route.ts`): Always clears Better‑Auth session cookies in the catch block; `__Secure‑` cookies get the `Secure` attribute when the incoming request is HTTPS or `NODE_ENV=production`.

### M2 – Meetings / Permissions
- **Atomic leave‑review** (`src/app/api/admin/permissions/[id]/review/route.ts`): All status changes, attendance record inserts, audit logging and streak recomputation now happen inside a single DB transaction, so a partial failure rolls back the whole review.
- **Correct series duration** (`src/app/api/admin/meeting-series/route.ts`): Duration is now computed from the supplied start/end times instead of hard‑coded `60`.
- **Participant de‑duplication** (`src/server/meetings.ts`): `createMeetingRecord` now deduplicates `participantIds` via `new Set()` before insertion, preventing unique‑index violations and 500 errors.
- **Evidence render on admin permission page** (`src/app/(admin)/admin/permissions/[id]/page.tsx`): Full‑size photo preview modal and support for HTTP `/api/evidence/<id>` URLs (not only `data:image/` data URLs).
- **Member‑page fallback removal** (`src/app/(member)/permissions/page.tsx`): Removed the hard‑coded fallback `usr‑nara` lookup when `currentUser` is not a member.

### M3 – QR / Token / Attendance
- **Atomic QR + token rotation** (`src/server/sessions.ts`): `openSession` and `regenerateQr` now rotate both QR code and backup token in one transaction. `closeSession` also finalises participant attendance records inside the same transaction, rejecting double‑close.
- **QR/PNG/JPG/PDF export** (`src/lib/qr/export.ts`): PNG/JPEG rendering via `qrcode` at 1024 px; manual single‑page A4 PDF built without extra dependencies. PDF verified with `pdfinfo` and rendered via `gs`. Unit tests (`tests/unit/qr-export.test.ts`).
- **Native QR scan for members** (`src/app/(member)/scan/page.tsx`): Native `BarcodeDetector` API for camera‑based QR detection; the “Simulasikan pemindaian” button is shown only in mock mode; real mode shows a “Gunakan token” link.
- **Backup‑token length 6–12** (`src/lib/validation.ts`, `tests/unit/validation.test.ts`): Token check‑in schema now accepts 6‑12 digits to match the admin‑configurable range; old 8‑digit enforcement removed.

### M4 – Evidence / DB Integrity
- **Orphan‑file cleanup** (`src/app/api/permissions/route.ts`): Evidence file is now deleted only after the DB row points at the new file; if the DB write fails the newly written file is removed so no orphan remains on disk.
- **DATABASE_URL trim** (`src/lib/db/index.ts`): The URL is trimmed before being passed to the postgres driver; a blank or whitespace‑only value fails with the intended message instead of a raw connection‑string error.
- **Transaction atomicity in closeSession** (`src/server/sessions.ts`): Participant finalisation and streak recomputation are inside the same transaction as session close, preventing a completed meeting with missing attendance rows.

### M6 – UX Revision: Confirmation Dialog, Meeting Form, 24-Hour Time
- **Native `window.confirm`/`alert` removed from business flows** (`src/components/ui/ConfirmDialog.tsx`): new reusable dialog with `role="dialog"`, `aria-modal`, Escape, focus trap, focus return to the trigger, loading state and a destructive variant. Used for meeting delete/cancel, attendance close, QR/token regeneration, and leave approve/reject. A separate component was chosen over the shared `Modal` because that one hard-codes `aria-labelledby="modal-title"`, so two open dialogs would collide.
- **Delete vs cancel rule surfaced in the dialog** (`src/app/(admin)/admin/meetings/page.tsx`): the delete dialog shows meeting name, date, time range and the consequence that history must be empty; a meeting with attendance records only offers "Batalkan" and its dialog states the history is kept. Completed meetings offer neither action.
- **Double-submit on the create form** (`src/app/(admin)/admin/meetings/new/page.tsx`): the submit handler guards with a ref **and** the button is disabled from state, so a fast double click no longer creates two meetings.
- **Inconsistent time input** (`src/components/ui/TimeInput24.tsx`): plain text `HH:mm` input replaces `type="time"`, whose picker is locale-dependent (12-hour dial on many locales). All meeting and attendance-window inputs now use it, so no AM/PM appears anywhere.
- **Divergent schedule validation** (`src/lib/meeting-schedule.ts`): one shared validator is used by the create form, `POST /api/admin/meetings` and `POST /api/admin/meeting-series`. It enforces `checkinOpensAt <= startsAt < lateAfter <= checkinClosesAt < endsAt`, rejects invalid `HH:mm`, end <= start, late outside the window, past dates and overnight meetings, with per-field messages.
- **Single top banner instead of field errors**: each invalid field now renders its own message and the typed values survive a failed submit.
- **Pre-existing type error in a dynamic route** (`src/app/api/admin/meetings/[id]/route.ts`): `params` was read synchronously under Next 15; converted to `await params`.
- **Flaky E2E infra** (`tests/e2e/flexmeet.spec.ts`, `tests/e2e/auth-routing.spec.ts`): the responsive audit is split into one test per viewport (a single 90-navigation chain crashed Chromium on low-RAM machines), the cross-tab logout test logs the second tab in through the UI (mock sessions are `sessionStorage`, i.e. tab-scoped), and console assertions ignore the intentional `404` from the removed `/admin/settings` probe.

## Remaining Known Issues
- Browser `useEffect` missing‑dependency warnings in `src/app/(member)/scan/page.tsx`.
- Evidence `saveEvidenceFromDataUrl` regex noted as potential ReDoS (low risk, input bounded).
- Some `__Secure‑` cookie edge‑cases on HTTPS still require the original cookie’s `Secure` flag to be preserved.
