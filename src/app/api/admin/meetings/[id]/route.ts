import "server-only";
import { NextResponse } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  attendanceCodes,
  attendanceRecords,
  attendanceSessions,
  meetings,
} from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { Errors } from "@/server/errors";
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

    const [meeting] = await db
      .select()
      .from(meetings)
      .where(eq(meetings.id, meetingId))
      .limit(1);
    if (!meeting) throw Errors.notFound("Pertemuan tidak ditemukan.");
    if (meeting.status === "completed") {
      throw Errors.conflict(
        "MEETING_COMPLETED",
        "Pertemuan yang sudah selesai tidak dapat dibatalkan."
      );
    }

    const [session] = await db
      .select()
      .from(attendanceSessions)
      .where(eq(attendanceSessions.meetingId, meetingId))
      .limit(1);

    const now = new Date();
    await db.transaction(async (tx) => {
      if (session && session.status === "open") {
        await tx
          .update(attendanceSessions)
          .set({ status: "closed", closedAt: now, closedBy: actor.userId })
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
 *  - Deletion revokes any outstanding QR/token credentials atomically and
 *    cascades the participant rows + not-open session via FK constraints.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id: meetingId } = await params;
    const db = getDb();

    const [meeting] = await db
      .select()
      .from(meetings)
      .where(eq(meetings.id, meetingId))
      .limit(1);
    if (!meeting) throw Errors.notFound("Pertemuan tidak ditemukan.");

    const [session] = await db
      .select()
      .from(attendanceSessions)
      .where(eq(attendanceSessions.meetingId, meetingId))
      .limit(1);

    if (session && session.status === "open") {
      throw Errors.conflict(
        "SESSION_OPEN",
        "Tutup sesi absensi terlebih dahulu sebelum menghapus pertemuan."
      );
    }

    const [recordCount] = await db
      .select({ count: sql<number>`cast(count(*) as int)` })
      .from(attendanceRecords)
      .where(eq(attendanceRecords.meetingId, meetingId));

    if ((recordCount?.count ?? 0) > 0) {
      throw Errors.conflict(
        "ATTENDANCE_RECORDS_EXIST",
        "Pertemuan memiliki riwayat kehadiran dan tidak dapat dihapus. Batalkan atau tutup sesi sebagai gantinya."
      );
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      if (session) {
        // Revoke every outstanding credential for this session, then remove
        // the (still not-open) session row so no orphan remains.
        await tx
          .update(attendanceCodes)
          .set({ revokedAt: now })
          .where(
            and(
              eq(attendanceCodes.sessionId, session.id),
              isNull(attendanceCodes.revokedAt)
            )
          );
        await tx
          .delete(attendanceSessions)
          .where(eq(attendanceSessions.id, session.id));
      }
      // Delete the meeting; participants cascade via ON DELETE CASCADE.
      await tx.delete(meetings).where(eq(meetings.id, meetingId));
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
