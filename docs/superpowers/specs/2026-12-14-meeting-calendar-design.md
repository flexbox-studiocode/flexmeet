# Meeting Creation and WIB Calendar Design

## Intent
Repair `/admin/meetings/new` workflow feedback and date handling while retaining server authorization. Diagnosis must report verified evidence, not claim an unproven root cause. Goal: reliable local PostgreSQL meeting creation and calendar rules aligned to Asia/Jakarta.

## Goals
- Establish reproducible facts about admin authentication, POST authorization and PostgreSQL persistence.
- Replace hardcoded form dates with today's calendar date in `Asia/Jakarta`.
- Reject past calendar dates in one-time and recurring forms and server endpoints.
- Show mapped, inline errors; retain form values and avoid redirect on failure.
- Preserve admin authorization and Better Auth sessions.

## Non-goals
Member management, identity card exports, streak export, and member profile removal belong to later milestones. No production/hosted database access, deployment, email, or schema changes.

## Approaches
1. **Minimal, verified repair (selected):** reuse existing server/API/database stack, implement a timezone-safe date helper, UI/API validation, and focused regression tests. No dependencies or abstractions unless tests require them. Chosen because schema/services already work and this isolates known defects.
2. Replace date handling or auth integration wholesale: rejected; unnecessary and risks existing security/business rules.
3. Bundle all requested phases into one change: rejected; large scope delays evidence and makes failures hard to isolate.

## Constraints and decisions
- Canonical timezone: `Asia/Jakarta`.
- `requireAdmin` stays mandatory.
- Dates before current Jakarta calendar date rejected with `PAST_DATE_NOT_ALLOWED`.
- Existing Postgres roles and Better Auth cookie/session flow remain unchanged.
- Existing working-tree user changes stay untouched.
- Push only if GitHub workflows do not trigger production deployment.

## Verification evidence
Local PostgreSQL at `127.0.0.1:5432/flexmeet_db` responds; admin row has `role=admin`; real email login yields admin session; `POST /api/admin/meetings` returned HTTP 201 and persisted meeting. Browser reproduction also created meeting successfully after server restart; form default was stale `2026-12-12`. Thus original 403 root cause is not established and must be recorded as not reproducible on tested instance.
