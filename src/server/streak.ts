import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { attendanceRecords, meetingParticipants, meetings, memberStreaks } from "@/lib/db/schema";
import { buildMeetings, buildRecords } from "@/server/serialize";
import { calculateMemberStreak } from "@/lib/streak";

/**
 * Recompute and persist a member's streak from the authoritative DTO logic.
 * Returns the current streak.
 */
export async function recomputeStreak(userId: string): Promise<number> {
  const db = getDb();
  const meetingRows = await db.select().from(meetings);
  const participantRows = await db
    .select()
    .from(meetingParticipants)
    .where(eq(meetingParticipants.userId, userId));
  const recordRows = await db
    .select()
    .from(attendanceRecords)
    .where(eq(attendanceRecords.userId, userId));

  const meetingDtos = buildMeetings(meetingRows, participantRows, []);
  const streak = calculateMemberStreak(userId, meetingDtos, buildRecords(recordRows));

  await db
    .insert(memberStreaks)
    .values({
      userId,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      calculatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: memberStreaks.userId,
      set: {
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
        calculatedAt: new Date(),
      },
    });

  return streak.currentStreak;
}
