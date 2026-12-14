# Admin dashboard runtime repair

## Intent
Restore local Admin Dashboard rendering without hiding backend failures, mock mode, authorization changes, database reset, or deployment.

## Proven facts
- Current `GET /admin/dashboard` on port 3000 returns HTTP 500.
- Same source and environment on isolated port 3100 returns HTTP 200.
- Deleting the isolated Next route artifact reproduces the HTTP 500.
- Current dev server has dashboard manifest entries but missing dashboard server/client route artifacts under `.next`.
- `/api/bootstrap` without a session returns the expected HTTP 401 JSON response.
- Database docs specify `127.0.0.1:5433/flexmeet_local`; current local environment resolves to `127.0.0.1:5432/flexmeet_db`. PostgreSQL is listening on 5432. Target DB must be inspected before configuration is changed.
- Dashboard KPI code has false fallback values: 24 participants and 83% attendance.

## Goals
- Repair stale Next development output safely.
- Require explicit runtime database configuration.
- Verify local PostgreSQL connection, roles, schema, and migrations without destructive DB operations.
- Keep HTTP backend mode and authorization intact.
- Make bootstrap and admin UI show controlled loading, failure, and empty states.
- Remove fake dashboard KPI values.
- Add focused regression coverage and run required quality gates.
- Record evidence and final status in `.docs` reports.

## Non-goals
- No database reset, truncate, drop, account deletion, migration-history rewrite, major dependency upgrade, mock-mode workaround, production deployment, force push, or destructive Git command.

## Approaches considered
1. Clear `.next` cache and restart only. Fast recovery, but leaves unsafe DB fallback, KPI misinformation, and no regression protection.
2. Full targeted repair (selected). Clear stale `.next` only after preserving evidence; make database URL explicit; verify actual local database before alignment; repair controlled provider/bootstrap state; remove fake KPI fallbacks; add route boundaries and tests.
3. Rewrite dashboard/auth/data flow. High regression risk. Not needed because source renders in isolated process and stale route output is proven initial 500 cause.

## Design
1. Capture route, API, process, DB, and artifact evidence in `.docs/ADMIN_DASHBOARD_500_ANALYSIS.md`.
2. Add test first for missing `DATABASE_URL` behavior, then remove `getDb()` fallback. Error must name missing configuration without exposing URL secrets.
3. Inspect PostgreSQL via credentials without emitting secrets: connection identity, schema, migration state, table presence, runtime/migration permissions. Resolve whether current 5432 database is legacy/wrong or documentation is stale. Align `.env.example` and local setup docs only after proof; do not overwrite `.env.local` without user approval if change is needed.
4. Repair stale local Next output with `.next` removal and controlled restart. Do not stop unknown user processes; current process is verified project dev server, so restart is permitted only after implementation/test preparation.
5. Preserve unauthenticated bootstrap as 401. Provider keeps empty authenticated state for 401 and adds distinguishable recoverable error state for unexpected bootstrap failure, retry action, and safe UI feedback.
6. Add Admin route `loading.tsx` and `error.tsx` in Indonesian. Error boundary offers retry and never exposes stack traces. Admin shell distinguishes guest, member, bootstrap failure, and authenticated admin.
7. Change dashboard calculations: no active meeting means `0 / 0` plus no-active-meeting status; no completed relevant records means `0%`; upcoming list gets an empty state. Attendance uses records scoped to eligible meeting participants. Time display remains Asia/Jakarta.
8. Add tests at existing framework boundaries. Run lint, typecheck, unit, standard E2E, HTTP E2E, build, and database checks. Record PASS/FAIL/BLOCKED/SKIPPED precisely.

## Boundaries
- Existing Next 15, React, Drizzle, Better Auth, Vitest, and Playwright remain. No new dependency.
- Sensitive values stay redacted. Error responses/logs must not include credentials, cookies, session tokens, or stack traces.
- Each testable milestone commits only its scoped files after verification. No push unless explicit deployment impact confirmed safe.

## Open implementation calls
- If documented 5433 target is absent while validated 5432 DB has current schema/data, document current local profile as 5432 instead of migrating it silently.
- If 5433 target exists and is authoritative, request confirmation before changing gitignored `.env.local`; committed template/docs may be updated after proof.
