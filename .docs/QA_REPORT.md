# QA Report

Run locally on Windows, PostgreSQL 18 (isolated cluster `.data/pg-local`, port
5433), Node/npm as pinned by `package-lock.json`. No deployment was performed.

| Check | Command | Result |
| --- | --- | --- |
| Lint | `npm run lint` | PASS (0 errors, 0 warnings) |
| Typecheck | `npx tsc --noEmit` | PASS |
| Unit + PostgreSQL integration | `npm test` (with `TEST_DATABASE_URL`) | PASS — 7 files, 35 tests |
| E2E (mock dataset) | `npm run test:e2e` | PASS — 3/3 |
| E2E (real HTTP + PostgreSQL) | `npm run test:e2e:http` | PASS — 3/3 |
| Production build | `npm run build` | PASS — 44 static pages, all routes compiled |
| DB migration | `npm run db:migrate` | PASS — applied to `flexmeet_local` and `flexmeet_test` |
| Local seed | `npm run db:seed:local` | PASS — 5 accounts verified (hash re-verified with `verifyPassword`) |
| Final DB state | SQL counts | PASS — see below |

## Test suites

### Unit (`tests/unit`)
- `recurrence` (2), `streak` (4), `validation` (4), `server-utils` (9),
  `server-crypto` (6), `server-serialize` (5).

### Integration (`tests/integration/db.test.ts`, real PostgreSQL)
- 5 tests against the disposable `flexmeet_test` database (schema migrated,
  Better Auth hashing/verification, constraint behaviour).

### E2E mock (`tests/e2e/flexmeet.spec.ts`, server forced to
`NEXT_PUBLIC_USE_MOCK_API=true` on port 3100)
1. Member journey: login validation, login, QR check-in + success, duplicate
   guard, camera-denied/closed/restricted states, expired token, recap, streak,
   leave submission with validation, leave detail, profile, password change.
2. Admin journey: login, recurring series preview + save, participants,
   attendance control (token, QR regenerate, close modal, final results), open
   attendance, member creation + activation link, suspend/reactivate, record
   correction + logs, leave review/approve, reports, per-member reports, settings.
3. Responsive zero-overflow audit: 360/390/768/1024/1440/1920px across 17 routes,
   asserting `scrollWidth - innerWidth <= 1`.

### E2E real HTTP (`tests/e2e-http/real-http.spec.ts`, port 3200, real
PostgreSQL; skips without credentials)
1. Admin signs in against the real backend and loads the admin dashboard.
2. Member signs in against the real backend and loads the member dashboard.
3. Invalid credentials are rejected with the localized error.
4. Meeting creation + WIB calendar (Milestone 5):
   - form default date equals `jakartaTodayIso()` and carries `min` = today;
   - submitting creates the meeting (201), redirects to `/admin/meetings`, the
     row appears in `/api/bootstrap`, `startsAt` = today 09:00 WIB, and an
     `attendanceSession` exists;
   - a past date is rejected by `POST /api/admin/meetings` with
     `422 PAST_DATE_NOT_ALLOWED`;
   - a past date typed in the form is blocked client-side with **no** request
     sent and the user stays on the page;
   - recurring series: `endDate < startDate` → `422 INVALID_DATE_RANGE`, valid
     range → `201` with the expected occurrence count;
   - guest → `401`, member → `403 FORBIDDEN`.

Credentials are supplied through `FLEXMEET_ADMIN_*` / `FLEXMEET_MEMBER_*`
environment variables only.

## Database verification (`flexmeet_local`)

```
users 5 (adit@flexboxstudio.site admin; rainer/kiandra/fakhri/bima members)
meetings 0 | meeting_series 0 | meeting_participants 0
attendance_sessions 0 | attendance_codes 0 | attendance_code_attempts 0
attendance_records 0 | leave_requests 0 | member_streaks 0 | audit_logs 0
system_settings 1 (default row)
```

## Known limitations / not run

- Docker-based deployment was **not** exercised (no daemon available locally).
- Multi-instance rate limiting is still in-memory (documented in `.docs/SECURITY.md`).
- Email delivery for activation links is out of scope; links are shown in the UI.
- The real-HTTP E2E suite covers authentication and dashboard bootstrap, not the
  full admin/attendance lifecycle, because that lifecycle requires seeded
  meetings which are intentionally absent from the clean database.

## Bugs found and fixed during QA

1. Better Auth `signInEmail({returnHeaders:true})` returns the session cookie as
   a response header; `getSession` received no cookie → every real login failed
   with 401. Fixed with `cookieHeaderFromSetCookie` in sign-in, activation, and
   demo routes.
2. `activeMeeting` jumped to an unrelated scheduled meeting after closing a
   session, hiding the "Hasil akhir" results view. Fixed by falling back to the
   most recently touched session's meeting.
3. Leave form preselected a meeting the member had already attended, which the
   server rejects. Now defaults to the first unattended meeting.
4. Password toggle `aria-label` collided with the field label in tests; the
   toggle is a `button` with `aria-pressed` and the tests target the textbox role.
5. `/admin/meetings/new` hard-coded dates in the past (`2026-12-12`, `2026-12-19`,
   end `2027-01-30`). Replaced with `jakartaTodayIso()` and an empty end date.
6. Meeting submit had no `catch`, so API failures surfaced as an unhandled
   `Runtime ApiError` and lost the form state. Added error mapping, inline
   message, retained values, disabled double-submit and no redirect on failure.
7. `refresh()` in `FlexMeetContext` could be overwritten by a slower, older
   `401` bootstrap response. Added a monotonic request sequence.
8. The 401 body of `POST /api/auth/sign-in/email` leaked an internal `debug`
   field; removed.

## Milestone 5 verification (local Linux, PostgreSQL 16.15 `flexmeet_db`)

Verified on 2026-12-14 WIB. See `.docs/MEETING_CREATION_BUG_ANALYSIS.md` for the
full evidence trail.

| Check | Command | Result |
| --- | --- | --- |
| Lint | `npm run lint` | PASS (0 errors, 0 warnings) |
| Typecheck | `npm run typecheck` | PASS |
| Unit tests | `npx vitest run` | PASS — 50 passed, 5 skipped (`tests/integration/db.test.ts` skipped: no `MIGRATION_DATABASE_URL` exported in the shell) |
| E2E mock | `npx playwright test` | **FAIL (environment)** — Playwright 1.65.2 expects `chromium_headless_shell-1255`; the machine only has `chromium-1259`/`chromium_headless_shell-1259`. Not a code failure; needs `npx playwright install chromium`. |
| E2E real HTTP | `npm run test:e2e:http` | SKIPPED — same missing browser binary |
| Production build | `npm run build` | PASS |
| Manual HTTP (curl) past date | `POST /api/admin/meetings` 2026-12-13 | `422 PAST_DATE_NOT_ALLOWED` |
| Manual HTTP today / tomorrow | same endpoint | `201` / `201` |
| Manual HTTP member / guest | same endpoint | `403 FORBIDDEN` / `401 UNAUTHORIZED` |
| Manual HTTP series past start | `POST /api/admin/meeting-series` | `422 PAST_DATE_NOT_ALLOWED` |
| Manual HTTP series end<start | same endpoint | `422 INVALID_DATE_RANGE` |
| Manual HTTP series valid | same endpoint | `201`, 1 occurrence, `startsAt=2026-12-14T02:00:00.000Z` |
| Browser repro (Playwright + Chrome) | admin login → `/admin/meetings/new` → submit | default date `2026-12-14`, `201`, redirect to `/admin/meetings` |
5. `drizzle.config.ts` ignored `.env.local`, so `db:migrate` failed with
   "MIGRATION_DATABASE_URL is not set". Now loads `.env.local` then `.env`.
