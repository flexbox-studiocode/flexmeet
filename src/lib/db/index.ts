import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Server-only Drizzle client using the restricted runtime role (DATABASE_URL).
 * The client is created lazily so `next build` does not try to connect.
 */
type Database = ReturnType<typeof drizzle<typeof schema>>;

let cached: Database | null = null;

export function getDb(): Database {
  if (cached) return cached;
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "Missing DATABASE_URL environment variable. Configure .env.local with the local runtime PostgreSQL connection string."
    );
  }
  const client = postgres(url, {
    prepare: false,
    max: 10,
    idle_timeout: 20,
    onnotice: () => {},
  });
  cached = drizzle(client, { schema });
  return cached;
}

export { schema };
export type { Database };
