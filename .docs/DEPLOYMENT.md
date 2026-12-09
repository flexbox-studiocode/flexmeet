# Deploying FlexMeet on Coolify

FlexMeet is a single Next.js (App Router) container plus a PostgreSQL 18
database. No Supabase/Firebase/Vercel.

## Components

| Component | Notes |
| --- | --- |
| App | This repo. `Dockerfile` at the root, listens on `:3000`. |
| Database | PostgreSQL 18 (Coolify-managed or external). |
| Volume | Private evidence storage mounted at `/app/.data/evidence`. |

## 1. Database

Create a PostgreSQL 18 resource in Coolify. Then create the same two roles as
locally (see `.docs/POSTGRESQL_LOCAL_SETUP.md` for the privilege matrix):

```sql
CREATE ROLE flexmeet_migrator LOGIN PASSWORD '<migrator-password>'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE flexmeet_app LOGIN PASSWORD '<app-password>'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

CREATE DATABASE flexmeet_db OWNER flexmeet_migrator ENCODING 'UTF8' TEMPLATE template0;

\c flexmeet_db
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO flexmeet_migrator;
GRANT USAGE ON SCHEMA public TO flexmeet_app;
GRANT CONNECT ON DATABASE flexmeet_db TO flexmeet_app;
ALTER DEFAULT PRIVILEGES FOR ROLE flexmeet_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO flexmeet_app;
ALTER DEFAULT PRIVILEGES FOR ROLE flexmeet_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO flexmeet_app;
```

> PostgreSQL 18 note: when the DB runs in a container, mount its volume at
> **`/var/lib/postgresql`** (PG 18 changed the data directory layout).

## 2. Application resource

- Source: this Git repository, branch `main`.
- Build: Dockerfile (default).
- Port: `3000`.
- Health check path: `/api/health` (returns `200`; inspect `database` field).

### Environment variables

Set these as secrets in Coolify (never commit them):

```
NEXT_PUBLIC_USE_MOCK_API=false
NEXT_PUBLIC_API_BASE_URL=/api
NEXT_PUBLIC_DEFAULT_TIMEZONE=Asia/Jakarta

APP_URL=https://your-domain.example
BETTER_AUTH_URL=https://your-domain.example
BETTER_AUTH_SECRET=<32+ byte random string>
TRUSTED_ORIGINS=https://your-domain.example

DATABASE_URL=postgres://flexmeet_app:<app-password>@<db-host>:5432/flexmeet_db
MIGRATION_DATABASE_URL=postgres://flexmeet_migrator:<migrator-password>@<db-host>:5432/flexmeet_db

UPLOAD_DIR=/app/.data/evidence
```

Do **not** set `ALLOW_DEMO_LOGIN` or `ALLOW_EMAIL_ONLY_ACTIVATION` in
production.

Generate the secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## 3. Persistent storage

Add a Coolify persistent volume for the container:

- Mount path: `/app/.data/evidence`
- This holds uploaded leave-request evidence. It must survive redeploys.
- It is **outside** `public/` and is only served through the authenticated
  `/api/evidence/[id]` route.

## 4. Migrate + seed (one-off)

Migrations run as the migration role, never the app role. Execute inside the
deployed container (Coolify → Terminal):

```bash
npm run db:migrate
# First deploy only:
npm run db:seed
```

Alternatively run the same commands from CI against the database with
`MIGRATION_DATABASE_URL` set. Never use `drizzle-kit push` in production.

## 5. Verify

- `GET https://your-domain/api/health` → `{"status":"ok","database":"up"}`
- `GET https://your-domain/login` renders.
- Log in as the seeded admin, create a member, activate it, create a meeting,
  open a session, check in with the QR/token.

## Upgrades

1. Merge to `main`.
2. Coolify rebuilds and redeploys.
3. `npm run db:migrate` for new migrations (before or immediately after the
   deploy, as long as migrations are backward compatible).

Never force-push `main`.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `no pg_hba.conf entry` | DB rules missing for the role; see local setup doc. |
| `password authentication failed` | Wrong password in `DATABASE_URL`. |
| Health shows `database: "down"` | Wrong host/port, DB not started, or firewall. |
| Login works, every API call 401 | `BETTER_AUTH_URL`/`APP_URL` or cookie domain mismatch; set the real https domain and `TRUSTED_ORIGINS`. |
| Evidence 404 after redeploy | Volume not mounted at `/app/.data/evidence`. |
