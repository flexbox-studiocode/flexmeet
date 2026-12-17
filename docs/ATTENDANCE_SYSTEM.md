# FlexMeet Attendance System

## Attendance lifecycle

- Admin opens attendance once while the meeting is `scheduled` and has time remaining. Repeated open requests cannot rotate an active session.
- Opening is server-side and transactional: persists window, opens one session per meeting, revokes old QR/token credentials, issues a new QR credential and backup token.
- QR and backup token are random server-generated secrets. Database stores hashes for verification and encrypted copies for admin presentation. Member bootstrap does not expose secrets.
- Check-in API validates credential hash, revocation/expiry, open session, server-side WIB window, participant membership, and existing check-in. Unique `(meeting_id, user_id)` prevents multiple records.
- Check-in method (`qr` or `token`) and server timestamp determine `present` versus `late`.
- Closing an open session revokes credentials and finalizes missing records in the same transaction as the audit and streak update. A meeting-specific or overlapping WIB period leave counts as `excused` when approved, then `pending_review` when pending. Others are marked `absent`. Existing check-ins and corrections are preserved.
- Completed and cancelled meetings cannot reopen. Completed presentation is read-only.

## Time policy

All wall-clock schedule inputs use `HH:mm` in `Asia/Jakarta`. Check-in close must be after open; late threshold must be within the window; QR expiry cannot outlive close. Overnight meetings/windows are rejected.

## Automatic closure

PostgreSQL stores instants as `timestamptz`. A member may check in from the opening instant until strictly before the earlier of the attendance deadline and meeting end. At 08:50:00 WIB a meeting ending at 08:50 rejects both QR and token even if a worker has yet to commit. The server reads [PostgreSQL clock_timestamp()](https://www.postgresql.org/docs/current/functions-datetime.html) after taking a shared meeting lock. Mutations use an exclusive [row lock](https://www.postgresql.org/docs/current/explicit-locking.html) and re-read the schedule. A conditional upsert handles concurrent submissions, including a preexisting leave record.

| Event | Session | Meeting | Missing records |
| --- | --- | --- | --- |
| Early attendance deadline | Closed | Ongoing until meeting end | Finalized |
| Meeting end with open attendance | Closed | Completed | Finalized |
| Meeting end without ever opening | Closed if present | Completed | Remain unfinalized |
| Manual close while open | Closed | Completed immediately | Finalized |
| Cancellation | Closed if present | Cancelled | No penalties |

[Next.js instrumentation](https://nextjs.org/docs/15/app/api-reference/file-conventions/instrumentation) starts a non-overlapping worker in the persistent Node container when `DATABASE_URL` is configured and mock mode is off. It sweeps immediately and every ten seconds aligned with minute boundaries. The stored automatic `closed_at` is the effective deadline. Audit timestamps show actual processing time. Read-through checks also run before bootstrap, attendance reports and session GET. A stopped server or unavailable database delays persistence until recovery. A scale-to-zero platform would require an external scheduler.

No schema migration is introduced. Before rollout, back up the database and inspect outstanding sessions using the read-only query below. Startup reconciles overdue rows, including older meetings. Review stale open rosters first because missing required attendees may become absent. Rolling back the application does not reverse those records.

```sql
SELECT m.id, m.status, m.ends_at, s.status AS attendance, s.checkin_closes_at
FROM meetings m LEFT JOIN attendance_sessions s ON s.meeting_id = m.id
WHERE m.status IN ('scheduled', 'ongoing')
  AND (m.ends_at <= CURRENT_TIMESTAMP OR
       (s.status = 'open' AND s.checkin_closes_at <= CURRENT_TIMESTAMP));
```

To verify on staging, schedule a short meeting, check one member in, leave a second member unrecorded and close all browsers. After the next sweep verify the query no longer returns that meeting. Inspect `audit_logs` for `session.auto_closed` and `meeting.auto_completed`, confirm code revocation, then check the member statuses and export. Watch for repeated `automatic closure failed` logs and overdue rows.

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
