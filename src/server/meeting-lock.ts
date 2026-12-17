import "server-only";
import { eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { meetings } from "@/lib/db/schema";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Lifecycle mutations lock the meeting first, then read session, codes and attendance. */
export async function lockMeeting(tx: Transaction, meetingId: string) {
  const [meeting] = await tx.select().from(meetings)
    .where(eq(meetings.id, meetingId)).for("update");
  return meeting;
}

/** Unlike now(), clock_timestamp() includes time spent waiting on the lock. */
export async function databaseTime(tx: Transaction): Promise<Date> {
  const [row] = await tx.execute(sql`select extract(epoch from clock_timestamp()) * 1000 as ms`);
  return new Date(Number(row.ms));
}
