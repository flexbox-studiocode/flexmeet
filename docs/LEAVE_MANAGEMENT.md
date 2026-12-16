# Leave Management

## Request types

- `meeting`: leave for one meeting; `meeting_id` is required.
- `period`: inclusive `start_date`/`end_date` range in WIB; `meeting_id` is null. The member must have at least one required meeting in the range.
- Existing rows are migrated as `meeting` by the DB default, preserving current records.

## Member flow

Members can submit meeting or period leave with reason, optional description, and optional private JPEG/PNG/WebP evidence (5 MB max). The server validates input, participant membership, dates, range overlap, attendance state, and evidence content. Success popup appears only after API success; failures preserve entered data.

Member history includes both request types, even when no meeting relation exists. Detail pages show period range, status, review timestamp and admin note.

## Admin decisions

Only Admin can approve or reject. Review updates status, reviewer, timestamp, note, and audit log transactionally.

- Meeting approval marks attendance `excused` only if no `present`/`late` record exists.
- Period approval applies to required meetings in range; existing `present`/`late` records remain unchanged and existing attendance rows are not duplicated.
- Rejection creates no excused record. Rejected request and reason remain visible to the member.

## Evidence and access

Evidence lives outside `public/` in private `UPLOAD_DIR`. `GET /api/evidence/{requestId}` requires the request owner or Admin. Production deployment must mount persistent storage at configured upload path.

## Notification behavior

Member dashboard announces approved/rejected decisions only when the member's snapshot contains a real decision timestamp. Last-seen marker is local to that member/browser; first visit sets baseline and does not fabricate notifications.

## API

- `POST /api/permissions`: submit `requestType`, `meetingId` or `startDate`/`endDate`, `reason`, optional description/evidence.
- `GET /api/permissions`: authenticated member's requests.
- `POST /api/admin/permissions/{id}/review`: Admin-only approve/reject.
- `GET /api/evidence/{id}`: authorized private evidence stream.
