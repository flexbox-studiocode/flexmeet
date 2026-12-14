import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Next.js loads `.env.local` automatically; drizzle-kit does not. Load the same
// files here so `npm run db:migrate` sees the local [MIGRATION_]DATABASE_URL.
config({ path: ".env.local" });
config();

const databaseUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "Missing MIGRATION_DATABASE_URL or DATABASE_URL environment variable. Configure .env.local before running Drizzle Kit."
  );
}

/**
 * Drizzle Kit configuration.
 *
 * Migrations are generated/run with the migration role (MIGRATION_DATABASE_URL,
 * a.k.a. flexmeet_migrator). The application runtime uses DATABASE_URL
 * (flexmeet_app) and must never run migrations.
 */
export default defineConfig({
  schema: "./src/lib/db/schema/index.ts",
  out: "./src/lib/db/migrations",
  dialect: "postgresql",
  dbCredentials: { url: databaseUrl },
  strict: true,
  verbose: true,
});
