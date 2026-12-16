# Backup & Restore — FlexMeet Production

## What Is Backed Up

1. PostgreSQL database `flexmeet_production` (pg_dump custom format).
2. Evidence/avatar storage volume `/app/.data/evidence` (tar).
3. `BETTER_AUTH_SECRET` (stored in Coolify only; required to decrypt QR/token secrets).

## Schedule (Cron on VPS)

Single job: `/etc/cron.d/flexmeet-backup` runs `/usr/local/sbin/flexmeet-backup.sh` daily at 02:00, logging to `/var/log/flexmeet-backup.log`.

Script does:

1. `docker exec <db> pg_dump -U flexmeet_migrator -d flexmeet_production --format=custom --no-owner --no-privileges` → docker cp → `/data/backups/flexmeet-<date>.dump`.
2. `docker cp <app>:/app/.data/evidence` → tar → `/data/backups/flexmeet-evidence-<date>.tar.gz`.
3. Promotes copies to `weekly/` on Sunday and `monthly/` on the 1st.
4. Retention: daily 7, weekly 4, monthly 3 (pruned by count).

Backups live on the VPS host at `/data/backups` (outside the DB volume).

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
