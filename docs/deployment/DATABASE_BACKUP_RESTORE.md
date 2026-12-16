# Backup & Restore — FlexMeet Production

## What Is Backed Up

1. PostgreSQL database `flexmeet_production` (pg_dump custom format).
2. Evidence/avatar storage volume `/app/.data/evidence` (tar).
3. `BETTER_AUTH_SECRET` (stored in Coolify only; required to decrypt QR/token secrets).

## Schedule (Cron on VPS)

| Job | Schedule | Command | Target |
|-----|----------|---------|--------|
| Database dump | 02:00 daily | `pg_dump --format=custom --no-owner --no-privileges` | `/data/backups/flexmeet-<date>.dump` |
| Evidence archive | 02:30 daily | `tar czf` | `/data/backups/flexmeet-evidence-<date>.tar.gz` |

Cron files: `/etc/cron.d/flexmeet-backup`, `/etc/cron.d/flexmeet-evidence`.
Backups kept on the VPS host outside the database volume; implement off-host copy/retention policy (7 daily / 4 weekly / 3 monthly) as next step.

## Backup Command Examples

```
pg_dump --format=custom --no-owner --no-privileges \
  --file flexmeet-2026-12-16.dump \
  "postgres://flexmeet_migrator:<password>@bb0smdy1mo3w94qao5l6nvq0:5432/flexmeet_production"

tar czf flexmeet-evidence-2026-12-16.tar.gz -C /app/.data evidence
```

## Restore Procedure

Restore into an empty database:

```
createdb -O flexmeet_migrator flexmeet_production   # if missing
pg_restore --no-owner --no-privileges --clean --if-exists \
  --dbname "postgres://flexmeet_migrator:<password>@bb0smdy1mo3w94qao5l6nvq0:5432/flexmeet_production" \
  flexmeet-YYYY-MM-DD.dump
```

After restore (dump taken without privileges), re-grant:

```
\c flexmeet_production
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO flexmeet_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO flexmeet_app;
ALTER DEFAULT PRIVILEGES FOR ROLE flexmeet_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO flexmeet_app;
ALTER DEFAULT PRIVILEGES FOR ROLE flexmeet_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO flexmeet_app;
```

Then verify app role cannot run DDL, run `npm run db:migrate` (applies anything newer than the dump), and redeploy the app container.

Evidence files:

```
mkdir -p /app/.data/evidence
tar xzf flexmeet-evidence-YYYY-MM-DD.tar.gz -C /app/.data
```

Keep DB and evidence consistent (restore both from same day).

## Restore Drill

Restore drills must be performed on a scratch database before trusting a backup. A backup never restored is not verified.

## Rotation

Rotating `BETTER_AUTH_SECRET` invalidates all sessions and stored QR/token secrets. Regenerate QR/backup tokens after rotation.
