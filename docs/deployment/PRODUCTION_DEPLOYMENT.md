# Production Deployment — FlexMeet

**Domain:** https://flexmeet.flexbox.web.id  
**Branch:** main  
**Coolify:** 4.7.11  
**Deployed image:** qezuatyfkksgygh4lklhoefk:a60ed668b590a26242b629c080721ac7ee8f06f4  
**Application container:** qezuatyfkksgygh4lklhoefk-* (latest restart 2026-12-16T11:15Z)  
**Database:** flexmeet-prod (PostgreSQL 18.7, container bb0smdy1mo3w94qao5l6nvq0)

## Architecture

- One Next.js 15 App Router container (`dockerfile` build pack), port 3000.
- One Coolify-managed PostgreSQL 18 container on the same Docker network; private, no published port.
- Persistent volume `qezuatyfkksgygh4lklhoefk-flexmeet-evidence` mounted at `/app/.data/evidence` (leave-request evidence + avatars).
- Health check: GET `http://localhost:3000/api/health`, interval 10s, timeout 10s, retries 6, start period 60s.
- Traefik reverse proxy routes `flexmeet.flexbox.web.id` → app :3000; HTTPS forced; HTTP→HTTPS 302.

## Deployment Steps Performed

1. Infrastructure audit read-only on VPS (hosts, Docker, Coolify, ports, disk, memory).
2. Repository audit: Dockerfile present (multi-stage), production build confirmed, NEXT_PUBLIC_* build args added.
3. Created Coolify PostgreSQL 18 (image `postgres:18-alpine`, volume at `/var/lib/postgresql`).
4. Created least-privilege roles `flexmeet_app` (DML only) and `flexmeet_migrator` (schema owner), database `flexmeet_production`, UTF8 + Asia/Jakarta timezone.
5. Grants: revoked PUBLIC on schema public; schema owner migrator; app granted CONNECT, USAGE, SELECT/INSERT/UPDATE/DELETE on tables, USAGE/SELECT on sequences; app cannot run DDL.
6. Applied Drizzle migrations (3 files) using `flexmeet_migrator`; history table `drizzle.__drizzle_migrations` shows 3 migrations applied.
7. Created application from public GitHub repo `flexbox-studiocode/flexmeet`, branch main.
8. Set 12 environment variables in Coolify (production values; secrets `is_shown_once`, build-time `NEXT_PUBLIC_*` marked build-time).
9. Added persistent volume `/app/.data/evidence`.
10. Triggered deploy via Coolify API; image built; rolling update; health check passed (healthy).
11. Provisioned first admin via `npm run db:seed` (one-off), then removed demo member row.

## Verified (Production Domain)

- DNS resolves to 217.216.146.40 from public resolvers (1.1.1.1, 8.8.8.8).
- HTTPS: Let's Encrypt certificate issued for `flexmeet.flexbox.web.id`, valid until 2027-03-16.
- HTTP → HTTPS redirect (302).
- `GET /api/health` → `{"status":"ok","database":"up"}`.
- Unauthenticated `/admin` and `/dashboard` → 307 to `/login` (mock mode disabled).
- Admin sign-in via `POST /api/auth/sign-in/email` returns 200 with user payload (admin, email verified).

## Upgrade Path

- Merge changes to `main`; Coolify redeploys on push.
- New migrations: run `npm run db:migrate` once inside the app container before/after deploy (backward compatible only).
- Never `drizzle-kit push` or schema reset in production.
