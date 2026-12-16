# Environment Variables — Production

Source of truth: Coolify → Application → Environment Variables.
A template (no secrets) is at `.env.production.example`.

## Public / Build-Time

| Variable | Value | Build Time | Runtime |
|----------|-------|------------|---------|
| NEXT_PUBLIC_USE_MOCK_API | false | yes | yes |
| NEXT_PUBLIC_API_BASE_URL | /api | yes | yes |
| NEXT_PUBLIC_DEFAULT_TIMEZONE | Asia/Jakarta | yes | yes |

These are inlined into client/middleware bundles by `next build`. Declared as Docker build args so Coolify passes them during build.

## Runtime Only

| Variable | Value |
|----------|-------|
| NODE_ENV | production |
| APP_URL | https://flexmeet.flexbox.web.id |
| BETTER_AUTH_URL | https://flexmeet.flexbox.web.id |
| TRUSTED_ORIGINS | https://flexmeet.flexbox.web.id |
| TZ | Asia/Jakarta |
| UPLOAD_DIR | /app/.data/evidence |
| DATABASE_URL | postgres://flexmeet_app:<pw>@bb0smdy1mo3w94qao5l6nvq0:5432/flexmeet_production |
| MIGRATION_DATABASE_URL | postgres://flexmeet_migrator:<pw>@bb0smdy1mo3w94qao5l6nvq0:5432/flexmeet_production |

## Secrets

- `BETTER_AUTH_SECRET` — 32+ byte random string; signs sessions and derives AES/HMAC keys for QR/token secrets. Keep stable across redeploys; rotation invalidates sessions and stored QR/token secrets.
- `DATABASE_URL` / `MIGRATION_DATABASE_URL` — strong random passwords per role.

Values are marked `is_shown_once=true` in Coolify; never committed to git.

## Deliberately Unset (Production)

- `ALLOW_DEMO_LOGIN`, `ALLOW_EMAIL_ONLY_ACTIVATION`, `SEED_*` (except one-time first admin provisioning).

## Rotation

- Rotating `BETTER_AUTH_SECRET`: maintenance window; invalidates sessions and QR/token ciphertexts.
- Rotating role passwords: update Coolify env + redeploy.
