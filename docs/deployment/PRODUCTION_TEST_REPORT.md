# Production Test Report — FlexMeet

**Domain:** https://flexmeet.flexbox.web.id  
**Test date:** 2026-12-16  
**Status:** Core infrastructure verified; functional API smoke tests pending browser-based full test.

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

## Pending Functional Tests (Browser/API)

Admin login → dashboard → create meeting → edit → open attendance → generate QR → backup token → regenerate → close → presentation → report → manage member → approve leave → export Excel.

Member login → dashboard → scan QR → input token → history → leave requests → upload evidence → decision → streak.

Cross-role: separate browser contexts, no session swap, QR/token correctness, synchronized permissions, no duplicate attendance records.

## Backup

- Cron jobs installed: database dump 02:00 daily, evidence tar 02:30 daily.
- Restore drill: scheduled as follow-up on scratch database.

## Notes

- Admin provisioned via one-off seed; demo data cleaned.
- Secrets never committed or printed.
- `NEXT_PUBLIC_*` values declared as Docker build args; production build uses correct values.
