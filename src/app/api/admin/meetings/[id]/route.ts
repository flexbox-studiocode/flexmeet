import "server-only";
import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  attendanceCodes,
  attendanceRecords,
  attendanceSessions,
  meetings,
  leaveRequests,
} from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { Errors } from "@/server/errors";
import { databaseTime, lockMeeting } from "@/server/meeting-lock";
import { recomputeStreaks } from "@/server/streak";
import { logAudit } from "@/server/audit";

const cancelSchema = z.object({ status: z.literal("cancelled") });

/**
 * Cancel a meeting instead of deleting it. Used for meetings that already have
 * attendance history (records/sessions), where a hard delete is refused so the
 * history survives. Cancelling revokes outstanding credentials atomically and
 * blocks any future QR issuance for that meeting.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id: meetingId } = await params;
    await readJson(request, cancelSchema);
    const db = getDb();

    const meeting = await db.transaction(async (tx) => {
      const current = await lockMeeting(tx, meetingId);
      if (!current) throw Errors.notFound("Pertemuan tidak ditemukan.");
      if (current.status === "completed" || current.status === "cancelled") {
        throw Errors.conflict("MEETING_COMPLETED", "Pertemuan sudah selesai atau dibatalkan.");
      }
      const [session] = await tx.select().from(attendanceSessions)
        .where(eq(attendanceSessions.meetingId, meetingId));

      const now = await databaseTime(tx);
      if (session && session.status !== "closed") {
        await tx
          .update(attendanceSessions)
          .set({ status: "closed", closedAt: now, closedBy: actor.userId, backupTokenVisible: false })
          .where(eq(attendanceSessions.id, session.id));
      }
      if (session) {
        await tx
          .update(attendanceCodes)
          .set({ revokedAt: now })
          .where(
            and(
              eq(attendanceCodes.sessionId, session.id),
              isNull(attendanceCodes.revokedAt)
            )
          );
      }
      await tx
        .update(meetings)
        .set({ status: "cancelled", updatedAt: now })
        .where(eq(meetings.id, meetingId));
      const affected = await tx.select({ userId: attendanceRecords.userId })
        .from(attendanceRecords).where(eq(attendanceRecords.meetingId, meetingId));
      if (affected.length) await recomputeStreaks(affected.map((r) => r.userId), tx);
      return current;
    });

    await logAudit({
      actorId: actor.userId,
      action: "meeting.cancelled",
      entityType: "meeting",
      entityId: meetingId,
      meetingId,
      reason: `Pertemuan "${meeting.title}" dibatalkan oleh admin.`,
    });

    return NextResponse.json(
      { success: true, message: "Pertemuan dibatalkan." },
      { status: 200 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * Permanently delete a meeting that has no attendance history.
 *
 * Rules (enforced server-side, never trusted from the UI):
 *  - Only admins may delete.
 *  - A meeting with an OPEN session, recorded attendance, or finalized
 *    attendance must NOT be hard-deleted: history has to survive. Those cases
 *    return 409 and the caller should cancel/close instead.
 *  - Only an unused session and participant list may be cascade-deleted.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id: meetingId } = await params;
    const db = getDb();

    const meeting = await db.transaction(async (tx) => {
      const current = await lockMeeting(tx, meetingId);
      if (!current) throw Errors.notFound("Pertemuan tidak ditemukan.");
      const [session] = await tx.select().from(attendanceSessions)
        .where(eq(attendanceSessions.meetingId, meetingId));
      if (session?.status === "open") {
        throw Errors.conflict(
          "SESSION_OPEN",
          "Tutup sesi absensi terlebih dahulu sebelum menghapus pertemuan."
        );
      }

      const [record] = await tx.select({ id: attendanceRecords.id })
        .from(attendanceRecords).where(eq(attendanceRecords.meetingId, meetingId)).limit(1);
      const [leave] = await tx.select({ id: leaveRequests.id })
        .from(leaveRequests).where(eq(leaveRequests.meetingId, meetingId)).limit(1);
      if (record || leave || current.status === "completed" || session?.openedAt) {
        throw Errors.conflict(
          "ATTENDANCE_RECORDS_EXIST",
          "Riwayat absensi atau izin harus disimpan. Pertemuan ini tidak dapat dihapus."
        );
      }
      // FK cascades remove the unused session and its credentials together.
      await tx.delete(meetings).where(eq(meetings.id, meetingId));
      return current;
    });

    await logAudit({
      actorId: actor.userId,
      action: "meeting.deleted",
      entityType: "meeting",
      entityId: meetingId,
      meetingId: null,
      reason: `Pertemuan "${meeting.title}" dihapus oleh admin.`,
    });

    return NextResponse.json(
      { success: true, message: "Pertemuan dihapus." },
      { status: 200 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
