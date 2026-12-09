import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Liveness/readiness probe.
 *
 * Always answers HTTP 200 so a temporarily unreachable database does not put
 * the container into a restart loop; the `database` field lets Coolify (or an
 * uptime monitor) alert on `degraded`.
 */
export async function GET(): Promise<Response> {
  let database: "up" | "down" = "down";
  try {
    const sql = getDb();
    await Promise.race([
      sql.execute("select 1"),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("db timeout")), 2000)
      ),
    ]);
    database = "up";
  } catch {
    database = "down";
  }

  return NextResponse.json(
    {
      status: database === "up" ? "ok" : "degraded",
      service: "flexmeet",
      database,
      time: new Date().toISOString(),
    },
    { status: 200 }
  );
}
