# Deployment Readiness

## Status: Conditional Ready

Core checks pass, but production deployment waits for CI, real secret provisioning, database backup verification, and final review of remaining low-risk items.

## Verified

- `npx tsc --noEmit`: passed.
- `npm run lint`: passed.
- `npm test`: 155 passed, 0 failed; PostgreSQL integration included.
- `npm run build`: passed.
- Mock browser E2E: 5 passed.
- Real HTTP browser E2E: 14 passed.
- Database connection uses configured runtime role; no production reset or destructive migration performed.
- `.env`, `.env.local`, credentials, tokens, and private keys not committed.
- Authenticated routes return 401/403 correctly for guest/member authorization cases.
- Evidence is stored outside `public` and served through authorization checks.

## Pre-Deploy Checklist

1. Set `NODE_ENV=production` and `NEXT_PUBLIC_USE_MOCK_API=false`.
2. Provision Better Auth secret and production `DATABASE_URL` through secret manager; do not commit either value.
3. Run migrations with migration role; verify app role has only required runtime privileges.
4. Take and verify a PostgreSQL backup before migration.
5. Run `npm run build` in CI with production environment variables.
6. Run smoke tests against staging: sign-in, sign-out, admin/member authorization, meeting creation, QR/token check-in, evidence access.
7. Configure HTTPS; verify `__Secure-` cookie deletion over the real reverse proxy.
8. Configure monitoring for HTTP 5xx, database failures, failed workers, and evidence storage growth.
9. Roll out with a rollback plan and migration compatibility check.

## Blockers

- No production environment was available for this run.
- Browser E2E used local mock and local PostgreSQL, not production infrastructure.
- Remaining low-risk ReDoS concern in evidence parser should be fixed before high-risk public exposure.
