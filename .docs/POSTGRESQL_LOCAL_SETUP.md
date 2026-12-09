# Local PostgreSQL 18 setup (Windows)

FlexMeet uses **two** database roles so the running app can never run DDL or
touch anything outside its own database:

| Role | Used by | Privileges |
| --- | --- | --- |
| `flexmeet_migrator` | `npm run db:migrate`, `npm run db:seed` | Owns `flexmeet_db` + `public` schema; DDL |
| `flexmeet_app` | the Next.js app (`DATABASE_URL`) | `SELECT/INSERT/UPDATE/DELETE` on tables, `USAGE/SELECT` on sequences. No DDL. |

Both authenticate with `scram-sha-256` over `127.0.0.1` only.

---

## Safety contract

This setup **never**:

- touches other databases (`FlexKas`, `flexboard_db`, `school_db`, `postgres` …),
- changes the `postgres` superuser password,
- enables `trust` authentication,
- opens PostgreSQL to non-localhost addresses.

`scripts/setup-postgres.ps1` always writes a timestamped backup of
`pg_hba.conf` before editing it, and only appends records scoped to
`flexmeet_db` + the two FlexMeet roles.

---

## 1. Run the provisioning script (Administrator)

Open **PowerShell as Administrator**, `cd` into the repo, and run:

```powershell
# Superuser password is used only for this one command and never stored.
$env:PGPASSWORD = '<postgres superuser password>'

.\scripts\setup-postgres.ps1 `
  -AppPassword 'ySFWgoO45vBaWD1IIWDqO5TD' `
  -MigratorPassword 'khw-lDTICJ_nDC4MZTncu5CF'

Remove-Item Env:\PGPASSWORD
```

The passwords above match the values already written to `.env.local`. If you
rotate them, update `.env.local`'s `DATABASE_URL` / `MIGRATION_DATABASE_URL`
to match.

The script:

1. backs up `pg_hba.conf`,
2. creates/updates both roles with `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`,
3. creates `flexmeet_db` owned by `flexmeet_migrator` (only if missing),
4. revokes `PUBLIC` create rights on the `public` schema and grants the runtime
   role DML only,
5. appends localhost `scram-sha-256` rules for `flexmeet_db`,
6. reloads PostgreSQL and **verifies the privilege matrix**, failing loudly if
   any check is wrong.

If `pg_ctl reload` reports *Operation not permitted* (it needs to signal the
service owner), restart the service manually and re-run:

```powershell
Restart-Service postgresql-x64-18
```

---

## 2. Apply migrations and seed

```powershell
npm run db:migrate   # applies src/lib/db/migrations using MIGRATION_DATABASE_URL
npm run db:seed      # creates the admin + demo member + default settings
```

Seed credentials (override with `SEED_*` env vars):

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@flexbox.local` | `FlexMeetAdmin123!` |
| Member | `nara@flexbox.local` | `FlexMeetMember123!` |

Change both passwords right after first login in any shared environment.

---

## 3. Verify

```powershell
# App role can read but not create tables
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" `
  "postgres://flexmeet_app:ySFWgoO45vBaWD1IIWDqO5TD@127.0.0.1:5432/flexmeet_db" `
  -c "select count(*) from information_schema.tables where table_schema='public'"

& "C:\Program Files\PostgreSQL\18\bin\psql.exe" `
  "postgres://flexmeet_app:ySFWgoO45vBaWD1IIWDqO5TD@127.0.0.1:5432/flexmeet_db" `
  -c "create table should_fail(id int)"
# expected: ERROR: permission denied for schema public

# Live health check
curl http://localhost:3000/api/health
```

---

## Rollback / removal

Only if you deliberately want to remove FlexMeet locally:

```sql
DROP DATABASE IF EXISTS flexmeet_db;
DROP ROLE IF EXISTS flexmeet_app;
DROP ROLE IF EXISTS flexmeet_migrator;
```

Then remove the FlexMeet lines from `pg_hba.conf` (restore the timestamped
`.bak` file) and reload. This does **not** affect other databases.

---

## PG 18 note for Docker/Coolify

PostgreSQL 18 moved the default `PGDATA` to `/var/lib/postgresql/18/docker`
(the volume mount point is now `/var/lib/postgresql`, not
`/var/lib/postgresql/data`). When mounting a volume for the database
container, mount it at **`/var/lib/postgresql`**.
