import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Next.js loads `.env.local` automatically; drizzle-kit does not. Load the same
// files here so `npm run db:migrate` sees the local [MIGRATION_]DATABASE_URL.
config({ path: ".env.local" });
config();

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
  dbCredentials: {
    url:
      process.env.MIGRATION_DATABASE_URL ||
      process.env.DATABASE_URL ||
      "postgres://flexmeet_migrator@127.0.0.1:5432/flexmeet_db",
  },
  strict: true,
  verbose: true,
});
