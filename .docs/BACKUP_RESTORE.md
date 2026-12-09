# Backup & restore

## What must be backed up

1. **PostgreSQL** — all application + auth data (`flexmeet_db`).
2. **Evidence storage** — files under `UPLOAD_DIR` (default `.data/evidence`,
   in Docker `/app/.data/evidence`).
3. **`BETTER_AUTH_SECRET`** — required to keep sessions valid and to decrypt
   stored QR/token secrets. Store it in a password manager / secret manager.

If you lose the secret, sessions are invalidated and previously stored
QR/token secrets can no longer be re-displayed (they are AES-GCM encrypted with
a key derived from it). Data in `attendance_codes` becomes unreadable but the
app keeps working after regenerating codes.

## Backup the database

```bash
# Custom format, compressed, restorable with pg_restore
pg_dump --format=custom --no-owner --no-privileges \
  --file "flexmeet-$(date +%F).dump" \
  "postgres://flexmeet_migrator:<password>@<host>:5432/flexmeet_db"
```

Automate with a daily cron/Task Scheduler job and keep the last N dumps off the
host. Include the evidence directory in the same schedule:

```bash
tar czf "flexmeet-evidence-$(date +%F).tar.gz" -C /app/.data evidence
```

## Restore the database

Restore into an **empty** `flexmeet_db` (do not restore over a live database):

```bash
createdb -O flexmeet_migrator flexmeet_db          # if it does not exist
pg_restore --no-owner --no-privileges --clean --if-exists \
  --dbname "postgres://flexmeet_migrator:<password>@<host>:5432/flexmeet_db" \
  flexmeet-YYYY-MM-DD.dump
```

After restoring, re-apply the privilege grants (the dump is taken with
`--no-privileges`):

```sql
\c flexmeet_db
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO flexmeet_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO flexmeet_app;
```

Then verify the app role cannot run DDL (see the local setup doc) and run:

```bash
npm run db:migrate   # applies anything newer than the dump
```

## Restore evidence files

```bash
mkdir -p /app/.data/evidence
tar xzf flexmeet-evidence-YYYY-MM-DD.tar.gz -C /app/.data
```

File names are random UUIDs; the database stores the mapping, so keep DB and
files consistent (restore both from the same day).

## Restore drill

At least once, restore a dump into a scratch database and run the app against
it. A backup you have never restored is a guess, not a backup.

## Rotation

- Rotating `BETTER_AUTH_SECRET` invalidates all sessions and QR/token
  ciphertexts. Do it during a maintenance window.
- Rotating role passwords only requires updating `DATABASE_URL` /
  `MIGRATION_DATABASE_URL` and redeploying.
