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

## Remaining Known Issues
- Browser `useEffect` missing‑dependency warnings in `src/app/(member)/scan/page.tsx`.
- Evidence `saveEvidenceFromDataUrl` regex noted as potential ReDoS (low risk, input bounded).
- Some `__Secure‑` cookie edge‑cases on HTTPS still require the original cookie’s `Secure` flag to be preserved.
