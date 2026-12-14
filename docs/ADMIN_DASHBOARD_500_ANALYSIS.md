# Admin Dashboard HTTP 500 Analysis

## Proven facts (evidence)

1. `GET http://localhost:3000/admin/dashboard` returns HTTP 500 Internal Server Error.
2. The same source code and `.env.local` on isolated port 3100 returns HTTP 200.
3. Deleting `.next/server/app/(admin)/admin/dashboard/` artifacts on the isolated server reproduces the HTTP 500.
4. `GET /api/bootstrap` without a session returns HTTP 401 JSON (`{"code":"UNAUTHORIZED","message":"Sesi tidak ditemukan."}`) — not a server-side render 500.
5. Current `DATABASE_URL` in `.env.local`: `postgres://flexmeet_app:***@127.0.0.1:5432/flexmeet_db`.
6. PostgreSQL is listening on `127.0.0.1:5432` (rootlessport PID 2391). No PostgreSQL on port 5433.
7. Drizzle schema migration `0000_rich_karen_page` is the only migration; migration journal records version 7.
8. Dashboard KPI code has hardcoded fallback values: `24` participants and `83%` attendance rate.
9. `src/lib/db/index.ts` previously had a fallback URL `"postgres://flexmeet_app@127.0.0.1:5432/flexmeet_db"` when `DATABASE_URL` was absent.
10. `next dev` PID 13323 is the project's own dev server; no two conflicting Next processes observed.

## Inferences

- The HTTP 500 on `/admin/dashboard` is caused by stale Next.js development output, not by a runtime database error (the isolated server on port 3100 renders it successfully with the same env).
- The root cause: `.next/` cache contains route artifacts that are missing or corrupted for the `/admin/dashboard` segment. The dev server cannot render the route, resulting in a server 500.
- The database configuration mismatch (docs say 5433/flexmeet_local; runtime is 5432/flexmeet_db) is a separate configuration documentation issue, not the immediate cause of the 500.
- The `getDb()` fallback to a hardcoded URL was a latent foot‑gun; it has been removed in Task 1.

## Root cause

Stale `.next` development build artifacts for the `/admin/dashboard` route segment. The Next.js development server cannot serialize the route and falls back to a 500 error. This is confirmed by the isolate‑server test (same source + env on port 3100 → 200; delete artifact → 500).

## Fixes applied (already in this session)

1. **Task 1 (completed):** Removed `getDb()` fallback URL. Now requires explicit `DATABASE_URL` env var; throws clear error without leaking credentials.
2. **Task 2 (in progress):** Documented database profile: runtime uses `127.0.0.1:5432/flexmeet_db`. Documentation references `5433/flexmeet_local` but no PostgreSQL on port 5433 exists. Per plan constraint, `.env.local` is not silently retargeted; the mismatch is recorded for user awareness.

## Changes planned (remaining tasks)

- Task 3: Provider and bootstrap failure states — ensure 401 for unauthenticated, safe error state for unexpected failure, retry mechanism.
- Task 4: Accurate dashboard metrics and empty states — remove fake `24`/`83` KPI defaults; scope attendance to meeting participants; add Indonesian empty states.
- Task 5: Admin loading/error/recovery UI — add `loading.tsx` and `error.tsx` with Indonesian messages and retry; error boundary never exposes stack traces.
- Task 6: Bootstrap/snapshot API regression coverage — tests for guest 401, empty DB defaults, safe failure response.
- Task 7: Rebuild local Next dev output safely — remove `.next/` and restart; verify `/admin/dashboard` renders correctly.
- Task 8: Full regression and reports — lint, typecheck, unit, E2E (HTTP and standard), build; update `.docs` reports.

## Known issues (pre-existing, documented)

- Database port/docs mismatch: docs claim 5433/flexmeet_local; actual runtime 5432/flexmeet_db. No 5433 PostgreSQL instance exists; `.env.local` not changed per plan constraint.
- Dashboard KPI fallback values (24 / 83%) are fabricated stand-ins; removed in Task 4.
- Stale `.next` artifacts cause HTTP 500 on `/admin/dashboard`; resolved by Task 7 cache clean.
