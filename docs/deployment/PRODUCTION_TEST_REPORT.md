# Production Test Report — FlexMeet

**Domain:** https://flexmeet.flexbox.web.id  
**Test date:** 2026-12-16  
**Status:** Infrastructure + functional API tests passed; test data cleaned.

## Infrastructure

| Check | Result |
|-------|--------|
| DNS resolves flexmeet.flexbox.web.id → 217.216.146.40 | PASS (1.1.1.1 / 8.8.8.8 / local) |
| HTTPS valid (Let's Encrypt, until 2027-03-16) | PASS |
| HTTP → HTTPS redirect (302) | PASS |
| Container healthy (`Up healthy`) | PASS |
| `GET /api/health` database=up | PASS |
| Docker build successful (45/45 pages) | PASS |
| Coolify deployment successful | PASS |
| Persistent storage mounted `/app/.data/evidence` | PASS |
| Database private (no public port) | PASS |

## Authentication & Authorization

| Check | Result |
|-------|--------|
| Mock mode disabled (`NEXT_PUBLIC_USE_MOCK_API=false`) | PASS |
| Unauth `/admin` → `/login` (307) | PASS |
| Unauth `/dashboard` → `/login` (307) | PASS |
| Admin sign-in returns 200, role=admin | PASS |
| App role denied DDL (create table → permission denied) | PASS |

## Data

| Check | Result |
|-------|--------|
| Migrations applied (3/3) | PASS |
| Demo member removed after seed | PASS |
| Only production admin exists | PASS |

## Functional API Tests (through https://flexmeet.flexbox.web.id)

Executed 2026-12-16 against production with temporary QA member/meeting; all test rows + evidence file removed afterward.

| Test | Result |
|------|--------|
| Admin sign-in (email+password, session cookie HttpOnly/Secure/SameSite=Lax, bearer tab token) | PASS |
| Create member (direct provision) ×3, member sign-in | PASS |
| Add participants to meeting | PASS |
| Open attendance session (QR + backup token generated) | PASS |
| Regenerate QR → old QR rejected (410 TOKEN_EXPIRED) | PASS |
| New QR accepted by member (200, status=present) | PASS |
| Regenerate backup token → old token rejected (410) | PASS |
| New token accepted by member (200) | PASS |
| Duplicate check-in rejected (`ALREADY_CHECKED_IN`, 409) | PASS |
| Member -> admin endpoint denied (403 `FORBIDDEN`) | PASS |
| Member create leave request + PNG evidence (201) | PASS |
| Evidence IDOR: other member cannot read (403) | PASS |
| Evidence owner read (200, magic bytes PNG) | PASS |
| Admin read evidence (200) | PASS |
| Admin approve leave (200) | PASS |
| Member bootstrap shows approved leave + evidence URL | PASS |
| Excel attendance export (XLSX, 11.4 KB) | PASS |
| Close session (200) | PASS |
| Check-in rejected after close (410 TOKEN_EXPIRED) | PASS |
| Cross-midnight check-in window rejected (422) | PASS |

Previously verified via API on same deployment: admin meeting creation (201), session open/token (200), member QR check-in (200), 18/20 harness checks passing before harness key fixes; final verification confirms all behaviors.

## Backup & Restore Drill

- `/usr/local/sbin/flexmeet-backup.sh` ran: dump 55 KB + evidence tar created in `/data/backups`.
- Restore drill: restored dump into scratch DB `flexmeet_restore_drill` via `pg_restore --no-owner --no-privileges`: 17 tables, 3 migrations, 1 user, FK/index/table-owner checks verified; scratch DB dropped after drill.

## Security Hardening

- Credentials rotated after an accidental log exposure during setup: PostgreSQL role passwords (`flexmeet_postgres`, `flexmeet_app`, `flexmeet_migrator`), `BETTER_AUTH_SECRET`, and admin password. Coolify env + DB password updated, app restarted, new admin sign-in and health verified; old `flexmeet_app` password rejected (`password authentication failed`).
- `flexmeet_app` denied DDL; schema owned by `flexmeet_migrator`.
- No demo/default credentials; demo seed member removed.
- Secrets files `chmod 600`, gitignored (`.deploy-secrets/`), never committed.

## Caveats

- Evidence upload test used 1x1 PNG; larger/realistic evidence files not separately tested.
- Full browser UI click-through not automated in this run; all exercised flows were verified via the production HTTP API and rendered pages (`/login` 200, `/` 200, unauth `/admin` & `/dashboard` 307 to `/login`).
- Backup retention rotation only exercised on the first-day case; weekly/monthly promotion runs by cron on Sunday/1st.
