# Coolify Configuration — FlexMeet

**Version:** 4.7.11  
**Project:** FlexBox (`32enjjomebsxd77x9llygw9v`)  
**Environment:** production (`ksfwczgsk046yv7ownwpptgq`)  
**Server:** localhost (`cfyjnljbrw3hl0by9ceno9xm`)  
**Destination:** standalone docker coolify (`eyprbhydx9amjlyl6igmlz5z`)

## Application Resource

| Field | Value |
|-------|-------|
| Name | flexmeet-production |
| UUID | qezuatyfkksgygh4lklhoefk |
| Repository | https://github.com/flexbox-studiocode/flexmeet |
| Branch | main |
| Build pack | dockerfile |
| Build args | NEXT_PUBLIC_USE_MOCK_API, NEXT_PUBLIC_API_BASE_URL, NEXT_PUBLIC_DEFAULT_TIMEZONE |
| Ports exposed | 3000 |
| Domain | https://flexmeet.flexbox.web.id |
| Redirect | force HTTPS |
| Memory | 1024m limit / 384m reservation |
| CPU | 1.0 |

## Health Check

- Path: `/api/health`
- Port: 3000
- Scheme: http
- Method: GET
- Expected code: 200
- Interval: 10s | Timeout: 10s | Retries: 6 | Start period: 60s

## Persistent Storage

| Name | Mount path | Type |
|------|------------|------|
| qezuatyfkksgygh4lklhoefk-flexmeet-evidence | /app/.data/evidence | persistent |

## Environment Variables (12 total)

Build-time + runtime: NEXT_PUBLIC_USE_MOCK_API=false, NEXT_PUBLIC_API_BASE_URL=/api, NEXT_PUBLIC_DEFAULT_TIMEZONE=Asia/Jakarta.

Runtime only: NODE_ENV=production, APP_URL=https://flexmeet.flexbox.web.id, BETTER_AUTH_URL=https://flexmeet.flexbox.web.id, TRUSTED_ORIGINS=https://flexmeet.flexbox.web.id, TZ=Asia/Jakarta, UPLOAD_DIR=/app/.data/evidence.

Secrets (`is_shown_once=true`, never committed): BETTER_AUTH_SECRET, DATABASE_URL, MIGRATION_DATABASE_URL.

Database connection targets the Coolify database container on the internal Docker network (`bb0smdy1mo3w94qao5l6nvq0:5432`), never localhost, never exposed publicly.

## Database Resource

| Field | Value |
|-------|-------|
| Name | flexmeet-postgres-production |
| UUID | bb0smdy1mo3w94qao5l6nvq0 |
| Image | postgres:18-alpine |
| Database | flexmeet_production |
| User | flexmeet_postgres (Coolify internal superuser) |
| Public | false |
| Public port | none |
| Volume | postgres-data-bb0smdy1mo3w94qao5l6nvq0 at /var/lib/postgresql |
| Memory | 768m limit / 384m reservation |
| CPU | 0.75 |

## Not Changed

- Existing Coolify apps, services, databases, networks untouched.
- No host-level reverse proxy added.
- Firewall left inactive (Coolify/Traefik manages traffic).
