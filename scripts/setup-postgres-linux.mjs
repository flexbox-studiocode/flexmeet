import { randomBytes } from "node:crypto";
import postgres from "postgres";

/**
 * FlexMeet local PostgreSQL provisioning (Linux).
 *
 * Linux twin of scripts/setup-postgres.ps1. Creates the least-privilege runtime
 * role (flexmeet_app) and the migration role (flexmeet_migrator), then the
 * database, then the privilege matrix. Idempotent. Never touches other
 * databases and never changes the superuser password.
 *
 * Run: node scripts/setup-postgres-linux.mjs
 *
 * Env:
 *   PG_SUPERUSER_URL   superuser connection (default postgres://postgres:lerd@127.0.0.1:5432/postgres)
 *   DB_NAME            default flexmeet_db
 *   APP_PASSWORD       to create the role, or to rotate its password
 *   MIGRATOR_PASSWORD  to create the role, or to rotate its password
 *
 * A role that already exists is left untouched unless you pass its password
 * env var (pass it to rotate, then update .env.local to match). A missing
 * password for a role that does not exist yet is generated and printed once.
 */

const superUrl =
  process.env.PG_SUPERUSER_URL || "postgres://postgres:lerd@127.0.0.1:5432/postgres";
const dbName = process.env.DB_NAME || "flexmeet_db";
const appRole = "flexmeet_app";
const migratorRole = "flexmeet_migrator";

const appPassword = process.env.APP_PASSWORD;
const migratorPassword = process.env.MIGRATOR_PASSWORD;

const ident = (v) => `"${v.replace(/"/g, '""')}"`;
const lit = (v) => `'${v.replace(/'/g, "''")}'`;

const admin = postgres(superUrl, { max: 1, onnotice: () => {} });

try {
  const [{ exists: dbExists }] = await admin`
    SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = ${dbName}) AS exists
  `;

  const resolved = new Map();

  for (const [role, password] of [
    [appRole, appPassword],
    [migratorRole, migratorPassword],
  ]) {
    const [{ exists }] = await admin`
      SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ${role}) AS exists
    `;
    if (exists) {
      if (!password) {
        console.log(`[pg] role ${role} exists, password left as is`);
        continue;
      }
      await admin.unsafe(
        `ALTER ROLE ${ident(role)} WITH LOGIN PASSWORD ${lit(password)} NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`
      );
      resolved.set(role, password);
      console.log(`[pg] role ${role} password rotated`);
    } else {
      const generated = password || randomBytes(24).toString("base64url");
      await admin.unsafe(
        `CREATE ROLE ${ident(role)} WITH LOGIN PASSWORD ${lit(generated)} NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`
      );
      resolved.set(role, generated);
      console.log(`[pg] role ${role} created`);
    }
  }

  if (dbExists) {
    console.log(`[pg] database ${dbName} exists, contents untouched`);
  } else {
    await admin.unsafe(
      `CREATE DATABASE ${ident(dbName)} OWNER ${ident(migratorRole)} ENCODING 'UTF8' TEMPLATE template0`
    );
    console.log(`[pg] database ${dbName} created`);
  }

  await admin.end();

  const db = postgres(superUrl.replace(/\/[^/]*$/, `/${dbName}`), {
    max: 1,
    onnotice: () => {},
  });
  const ddl = [
    `REVOKE ALL ON SCHEMA public FROM PUBLIC`,
    `ALTER SCHEMA public OWNER TO ${ident(migratorRole)}`,
    `GRANT USAGE ON SCHEMA public TO ${ident(appRole)}`,
    `GRANT CONNECT ON DATABASE ${ident(dbName)} TO ${ident(appRole)}`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${ident(migratorRole)} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${ident(appRole)}`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${ident(migratorRole)} IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${ident(appRole)}`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${ident(appRole)}`,
    `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${ident(appRole)}`,
  ];
  for (const statement of ddl) await db.unsafe(statement);

  const checks = [
    ["app is not superuser", `SELECT NOT rolsuper FROM pg_roles WHERE rolname=${lit(appRole)}`],
    ["app cannot createdb", `SELECT NOT rolcreatedb FROM pg_roles WHERE rolname=${lit(appRole)}`],
    ["public schema owned by migrator", `SELECT pg_get_userbyid(nspowner)=${lit(migratorRole)} FROM pg_namespace WHERE nspname='public'`],
    ["PUBLIC has no CREATE on public", `SELECT NOT has_schema_privilege('public','public','CREATE')`],
  ];
  for (const [label, sql] of checks) {
    const rows = await db.unsafe(sql);
    if (rows[0][Object.keys(rows[0])[0]] !== true) {
      throw new Error(`privilege check failed: ${label}`);
    }
    console.log(`[pg] ok  ${label}`);
  }
  await db.end();

  if (resolved.size > 0) {
    console.log("\nPasswords (shown once — put these in .env.local):");
    for (const [role, password] of resolved) {
      const label = role === appRole ? "DATABASE_URL" : "MIGRATION_DATABASE_URL";
      console.log(`  ${label}=postgres://${role}:${password}@127.0.0.1:5432/${dbName}`);
    }
  } else {
    console.log("\nBoth roles already existed; .env.local still holds their passwords.");
  }
} catch (err) {
  console.error("[pg] failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
