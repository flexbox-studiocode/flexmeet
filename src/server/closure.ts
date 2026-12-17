import "server-only";
import { and, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  attendanceCodes,
  attendanceRecords,
  attendanceSessions,
  auditLogs,
  leaveRequests,
  meetingParticipants,
  meetings,
} from "@/lib/db/schema";
import { jakartaTodayIso } from "@/lib/datetime";
import { Errors } from "@/server/errors";
import { databaseTime, lockMeeting, type Transaction } from "@/server/meeting-lock";
import { recomputeStreaks } from "@/server/streak";

async function finalizeAttendance(tx: Transaction, meetingId: string, date: string, actorId: string | null) {
  const participants = await tx.select({ userId: meetingParticipants.userId })
    .from(meetingParticipants).where(eq(meetingParticipants.meetingId, meetingId));
  if (!participants.length) return;

  const userIds = participants.map((p) => p.userId);
  const leaves = await tx.select({ userId: leaveRequests.userId, status: leaveRequests.status })
    .from(leaveRequests)
    .where(and(
      inArray(leaveRequests.userId, userIds),
      inArray(leaveRequests.status, ["approved", "pending"]),
      or(
        eq(leaveRequests.meetingId, meetingId),
        and(
          eq(leaveRequests.requestType, "period"),
          lte(leaveRequests.startDate, date),
          gte(leaveRequests.endDate, date)
        )
      )
    ));
  const approved = new Set(leaves.filter((l) => l.status === "approved").map((l) => l.userId));
  const pending = new Set(leaves.filter((l) => l.status === "pending").map((l) => l.userId));

  // Never overwrite check-ins or an administrator's explicit correction.
  await tx.insert(attendanceRecords).values(userIds.map((userId) => {
    const status: "excused" | "pending_review" | "absent" =
      approved.has(userId) ? "excused" : pending.has(userId) ? "pending_review" : "absent";
    return {
      meetingId, userId, status, recordedBy: actorId,
      adminNote: "Penetapan otomatis saat sesi ditutup",
    };
  })).onConflictDoNothing({ target: [attendanceRecords.meetingId, attendanceRecords.userId] });

  await recomputeStreaks(userIds, tx);
}

/**
 * Null actor = automatic. Recheck the live schedule after acquiring the lock:
 * overlapping workers, a reschedule or a simultaneous manual close are safe.
 */
export async function closeMeeting(meetingId: string, actorId: string | null) {
  await getDb().transaction(async (tx) => {
    const meeting = await lockMeeting(tx, meetingId);
    const [session] = await tx.select().from(attendanceSessions)
      .where(eq(attendanceSessions.meetingId, meetingId));

    if (actorId && !session) throw Errors.notFound("Sesi absensi tidak ditemukan.");
    if (!meeting || meeting.status === "completed" || meeting.status === "cancelled" ||
        (actorId && session?.status !== "open")) {
      if (actorId) throw Errors.conflict("SESSION_CLOSED", "Sesi absensi belum dibuka atau sudah ditutup.");
      return;
    }

    const now = await databaseTime(tx);
    const complete = actorId !== null || now >= meeting.endsAt;
    const windowEnded = session?.status === "open" && now >= session.checkinClosesAt;
    if (!complete && !windowEnded) return;

    if (session && session.status !== "closed") {
      const deadline = windowEnded && session.checkinClosesAt < meeting.endsAt
        ? session.checkinClosesAt : meeting.endsAt;
      const closedAt = actorId && now < deadline ? now : deadline;
      await tx.update(attendanceSessions).set({
        status: "closed", closedAt, closedBy: actorId, backupTokenVisible: false,
      }).where(eq(attendanceSessions.id, session.id));
      await tx.update(attendanceCodes).set({ revokedAt: now })
        .where(and(eq(attendanceCodes.sessionId, session.id), isNull(attendanceCodes.revokedAt)));

      // A scheduled meeting that never took attendance must not silently
      // penalize every participant. Retain any existing attendance as-is.
      if (session.status === "open") {
        await finalizeAttendance(tx, meetingId, jakartaTodayIso(meeting.startsAt), actorId);
      }
      await tx.insert(auditLogs).values({
        actorId, meetingId, entityType: "session", entityId: session.id,
        action: actorId ? "session.closed" : "session.auto_closed",
        reason: session.status === "open"
          ? "Sesi absensi ditutup dan kehadiran difinalisasi."
          : "Jadwal berakhir tanpa pembukaan absensi. Kehadiran tidak diubah.",
      });
    }

    // An early attendance deadline does not end a meeting still in progress.
    if (complete) {
      await tx.update(meetings).set({ status: "completed", updatedAt: now })
        .where(eq(meetings.id, meetingId));
      if (!actorId) {
        await tx.insert(auditLogs).values({
          actorId, meetingId, entityType: "meeting", entityId: meetingId,
          action: "meeting.auto_completed", reason: "Waktu pertemuan berakhir.",
        });
      }
    }
  });
}

/** Startup, periodic sweep and read-through recovery share this idempotent path. */
export async function closeDueMeetings(meetingId?: string) {
  const due = await getDb().select({ id: meetings.id }).from(meetings)
    .leftJoin(attendanceSessions, eq(attendanceSessions.meetingId, meetings.id))
    .where(and(
      meetingId ? eq(meetings.id, meetingId) : undefined,
      inArray(meetings.status, ["scheduled", "ongoing"]),
      or(
        lte(meetings.endsAt, sql`current_timestamp`),
        and(eq(attendanceSessions.status, "open"), lte(attendanceSessions.checkinClosesAt, sql`current_timestamp`))
      )
    )).orderBy(meetings.endsAt);
  let failed = false;
  for (const { id } of due) {
    try {
      await closeMeeting(id, null);
    } catch {
      // One broken row must not starve all other meetings or expose SQL params.
      console.error("[flexmeet] automatic closure failed for meeting", id);
      failed = true;
    }
  }
  if (failed) throw new Error("Automatic closure incomplete");
}
