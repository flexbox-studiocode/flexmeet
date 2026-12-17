import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Database } from "@/lib/db";
import { attendanceRecords, meetingParticipants, meetings, memberStreaks } from "@/lib/db/schema";
import { buildMeetings, buildRecords } from "@/server/serialize";
import { calculateMemberStreak } from "@/lib/streak";
import type { Transaction } from "@/server/meeting-lock";

/** Fetch only countable history. One query + one upsert for the entire roster. */
export async function recomputeStreaks(userIds: string[], db: Transaction | Database) {
  const uniqueIds = [...new Set(userIds)].sort();
  if (uniqueIds.length === 0) return [];

  const history = await db.select({
    meeting: meetings, participant: meetingParticipants, record: attendanceRecords,
  }).from(attendanceRecords)
    .innerJoin(meetings, eq(meetings.id, attendanceRecords.meetingId))
    .innerJoin(meetingParticipants, and(
      eq(meetingParticipants.meetingId, attendanceRecords.meetingId),
      eq(meetingParticipants.userId, attendanceRecords.userId)
    ))
    .where(and(inArray(attendanceRecords.userId, uniqueIds), eq(meetings.countsForStreak, true)));

  const byUser = new Map<string, typeof history>();
  for (const row of history) {
    const rows = byUser.get(row.record.userId) ?? [];
    rows.push(row);
    byUser.set(row.record.userId, rows);
  }
  const now = new Date();
  const values = uniqueIds.map((userId) => {
    const rows = byUser.get(userId) ?? [];
    const streak = calculateMemberStreak(
      userId,
      buildMeetings(rows.map((r) => r.meeting), rows.map((r) => r.participant), []),
      buildRecords(rows.map((r) => r.record))
    );
    return {
      userId,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      lastCountedMeetingId: streak.recentMeetings[0]?.meetingId ?? null,
      calculatedAt: now,
    };
  });

  await db.insert(memberStreaks).values(values).onConflictDoUpdate({
    target: memberStreaks.userId,
    set: {
      currentStreak: sql`excluded.current_streak`,
      longestStreak: sql`excluded.longest_streak`,
      lastCountedMeetingId: sql`excluded.last_counted_meeting_id`,
      calculatedAt: sql`excluded.calculated_at`,
    },
  });
  return values;
}

export async function recomputeStreak(userId: string): Promise<number> {
  const [streak] = await recomputeStreaks([userId], getDb());
  return streak.currentStreak;
}
