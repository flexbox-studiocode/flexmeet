# FlexMeet Attendance System

## Attendance lifecycle

- Meeting starts `scheduled`; admin opens attendance only while meeting remains `scheduled` or `ongoing`.
- Opening is server-side and transactional: persists window, opens one session per meeting, revokes old QR/token credentials, issues a new QR credential and backup token.
- QR and backup token are random server-generated secrets. Database stores hashes for verification and encrypted copies for admin presentation. Member bootstrap does not expose secrets.
- Check-in API validates credential hash, revocation/expiry, open session, server-side WIB window, participant membership, and existing check-in. Unique `(meeting_id, user_id)` prevents multiple records.
- Check-in method (`qr` or `token`) and server timestamp determine `present` versus `late`.
- Closing transaction closes session, revokes credentials, completes meeting, and finalizes missing participant records as `excused`, `pending_review`, or `absent`. Streaks are recalculated after commit.
- Completed and cancelled meetings cannot reopen. Completed presentation is read-only.

## Time policy

All wall-clock schedule inputs use `HH:mm` in `Asia/Jakarta`. Check-in close must be after open; late threshold must be within the window; QR expiry cannot outlive close. Overnight meetings/windows are rejected.

## API surface

- `POST /api/admin/meetings/{id}/session/open`
- `POST /api/admin/meetings/{id}/session/close`
- `POST /api/admin/meetings/{id}/session/qr/regenerate`
- `POST /api/admin/meetings/{id}/session/token`
- `POST /api/attendance/check-in/qr`
- `POST /api/attendance/check-in/token`

Session controls require Admin. Check-in requires authenticated member and participant membership. Distinct API error codes let clients explain closed/not-open/expired/invalid/mismatch/non-participant/duplicate outcomes.

## Credential storage

`attendance_codes.secret_hash` is used for lookup. `secret_ciphertext` permits authorized admin UI to render current credentials. Rotation and close revoke previous codes. Never log or send credentials in member snapshots.

## Operations

Run `npm run db:migrate` before application startup after release. Configure runtime and migration PostgreSQL roles separately. Evidence attachments are stored outside web root; configure persistent storage for `UPLOAD_DIR`.

## Tests

`tests/integration/attendance.test.ts` exercises open, server credential issuance, QR/token check-in, duplicate prevention, participant denial, credential rotation/revocation, close finalization, and completed/cancelled read-only behavior against PostgreSQL.
