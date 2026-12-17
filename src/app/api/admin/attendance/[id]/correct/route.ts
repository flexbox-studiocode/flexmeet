import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { attendanceRecords, auditLogs, user } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { buildRecords } from "@/server/serialize";
import { lockMeeting } from "@/server/meeting-lock";
import { recomputeStreaks } from "@/server/streak";

const schema = z.object({
  status: z.enum(["present", "late", "excused", "pending_review", "absent"]),
  reason: z.string().trim().min(5, "Alasan koreksi wajib diisi (minimal 5 karakter).").max(400),
});

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;
    const dto = await readJson(request, schema);
    const db = getDb();

    const [target] = await db.select({ meetingId: attendanceRecords.meetingId, name: user.name })
      .from(attendanceRecords).innerJoin(user, eq(user.id, attendanceRecords.userId))
      .where(eq(attendanceRecords.id, id));
    if (!target) throw Errors.notFound("Catatan kehadiran tidak ditemukan.");

    const updated = await db.transaction(async tx => {
      const meeting = await lockMeeting(tx, target.meetingId);
      if (meeting?.status === "cancelled") {
        throw Errors.conflict("MEETING_CANCELLED", "Kehadiran pada pertemuan yang dibatalkan tidak dapat dikoreksi.");
      }
      const [record] = await tx.select().from(attendanceRecords)
        .where(eq(attendanceRecords.id, id)).for("update");
      if (!record) throw Errors.notFound("Catatan kehadiran tidak ditemukan.");
      const now = new Date();
      const timed = dto.status === "present" || dto.status === "late";
      const [result] = await tx.update(attendanceRecords).set({
        status: dto.status, recordedBy: actor.userId, adminNote: dto.reason,
        checkedInAt: timed ? record.checkedInAt ?? now : null,
        checkinMethod: timed ? record.checkinMethod ?? "manual" : null,
        updatedAt: now,
      }).where(eq(attendanceRecords.id, id)).returning();
      await tx.insert(auditLogs).values({
        actorId: actor.userId, action: "attendance.corrected", entityType: "attendance",
        entityId: id, meetingId: record.meetingId, targetUserName: target.name,
        previousStatus: record.status, newStatus: dto.status,
        methodLabel: "Koreksi manual", reason: dto.reason,
      });
      await recomputeStreaks([record.userId], tx);
      return result;
    });
    return NextResponse.json(buildRecords([updated])[0]);
  } catch (err) {
    return errorResponse(err);
  }
}
