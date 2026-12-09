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
  // A connection string is required at runtime. The placeholder below keeps
  // module evaluation (e.g. `next build`) from throwing; postgres-js does not
  // open a socket until the first query actually runs.
  const url =
    process.env.DATABASE_URL ||
    "postgres://flexmeet_app@127.0.0.1:5432/flexmeet_db";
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
