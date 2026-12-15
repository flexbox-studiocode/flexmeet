# Testing Report

## Unit Tests
- **155 tests passed**, 0 failed across 21 test files.
- Files: `tests/unit/` (crypto, serialization, validation, rate‑limit, member provisioning, datetime, dashboard metrics, server utils, card export, member identity card, server crypto, server serialize, serialize member, bootstrap classify, streak, qr‑export, db‑config, bootstrap snapshot).
- New tests: `tests/unit/api-client.test.ts` (15 tests covering empty/JSON/text/HTML/network/timeout/abort/HTTP‑error responses), `tests/unit/qr-export.test.ts` (2 tests verifying PDF generation).

## Integration Tests (PostgreSQL)
- **19 tests passed**, 0 failed (run with `source .env.local`).
- Files: `tests/integration/db.test.ts` (5 tests: unique email, CHECK constraint on streak, Better‑Auth password hash, system‑settings default timezone), `tests/integration/members.test.ts` (14 tests covering member/evidence integration).

## E2E Tests (Mock)
- **5 tests passed** (`tests/e2e/flexmeet.spec.ts`, `tests/e2e/admin-members.spec.ts`).
- Coverage: admin + member journeys, QR check‑in, token check‑in, duplicate guard, streak, permissions, report pages, responsive breakpoints.

## E2E Tests (Real HTTP)
- **14 tests passed** (`tests/e2e-http/real-http.spec.ts`).
- Includes original suite (admin/member login, dashboard, meeting creation, authorization) plus 3 regression tests added in this cycle:
  1. Sign‑out revokes session and leaves app on login page.
  2. Repeated participant IDs accepted once, not 500.
  3. QR rotation invalidates old codes and rotates backup token.

## Test Environment
- All suites run on local PostgreSQL container `lerd-postgres` (`flexmeet_db`).
- `NEXT_PUBLIC_USE_MOCK_API=true` for mock suite; `NEXT_PUBLIC_USE_MOCK_API=false` with proper `FLEXMEET_*` env vars for real‑HTTP suite.
- No hard‑coded secrets committed; `.env.local` and `.data/` remain gitignored.

## Coverage Gaps
- No end‑to‑end test for evidence file deletion on failed DB write (covered by code change and manual verification).
- No performance benchmark suite; micro‑benchmarks only.
- No browser‑only accessibility tests.
