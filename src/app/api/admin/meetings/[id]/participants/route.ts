import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, notInArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { lockMeeting, databaseTime } from "@/server/meeting-lock";
import { attendanceRecords, attendanceSessions, leaveRequests, meetingParticipants } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { assertParticipantsExist, getMeetingDto } from "@/server/meetings";

const schema = z.object({
  participantIds: z.array(z.string().min(1)).min(1, "Pilih minimal 1 peserta."),
});

export async function PUT(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;
    const { participantIds } = await readJson(request, schema);

    const db = getDb();
    await assertParticipantsExist(participantIds);

    const unique = [...new Set(participantIds)];
    await db.transaction(async (tx) => {
      const meeting = await lockMeeting(tx, id);
      if (!meeting) throw Errors.notFound("Pertemuan tidak ditemukan.");
      const [session] = await tx.select().from(attendanceSessions)
        .where(eq(attendanceSessions.meetingId, id));
      const now = await databaseTime(tx);
      if (meeting.status === "completed" || meeting.status === "cancelled" ||
          now >= meeting.endsAt || session?.status === "closed" ||
          (session?.status === "open" && now >= session.checkinClosesAt)) {
        throw Errors.conflict("SESSION_CLOSED", "Daftar peserta sudah ditutup.");
      }
      const [record] = await tx.select({ id: attendanceRecords.id }).from(attendanceRecords)
        .where(and(eq(attendanceRecords.meetingId, id), notInArray(attendanceRecords.userId, unique))).limit(1);
      const [leave] = await tx.select({ id: leaveRequests.id }).from(leaveRequests)
        .where(and(eq(leaveRequests.meetingId, id), notInArray(leaveRequests.userId, unique))).limit(1);
      if (record || leave) {
        throw Errors.conflict("PARTICIPANT_HISTORY", "Peserta dengan riwayat absensi atau izin tidak dapat dihapus.");
      }
      // Preserve added_by and created_at for unchanged memberships.
      await tx.delete(meetingParticipants)
        .where(and(eq(meetingParticipants.meetingId, id), notInArray(meetingParticipants.userId, unique)));
      await tx.insert(meetingParticipants).values(unique.map((userId) => ({
        meetingId: id, userId, addedBy: actor.userId,
      }))).onConflictDoNothing();
    });

    return NextResponse.json(await getMeetingDto(id));
  } catch (err) {
    return errorResponse(err);
  }
}
