import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { attendanceRecords, user } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { buildRecords } from "@/server/serialize";
import { logAudit } from "@/server/audit";
import { recomputeStreak } from "@/server/streak";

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

    const [record] = await db
      .select()
      .from(attendanceRecords)
      .where(eq(attendanceRecords.id, id))
      .limit(1);
    if (!record) throw Errors.notFound("Catatan kehadiran tidak ditemukan.");

    const previousStatus = record.status;
    const now = new Date();

    // Manual correction: keep an actual check-in timestamp/method only when the
    // corrected status is present/late; otherwise clear them.
    const actual = dto.status === "present" || dto.status === "late";
    await db
      .update(attendanceRecords)
      .set({
        status: dto.status,
        recordedBy: actor.userId,
        adminNote: dto.reason,
        checkedInAt: actual ? record.checkedInAt ?? now : null,
        checkinMethod: actual ? record.checkinMethod ?? "manual" : null,
        updatedAt: now,
      })
      .where(eq(attendanceRecords.id, id));

    const [target] = await db.select().from(user).where(eq(user.id, record.userId)).limit(1);

    await logAudit({
      actorId: actor.userId,
      action: "attendance.corrected",
      entityType: "attendance",
      entityId: id,
      meetingId: record.meetingId,
      targetUserName: target?.name ?? null,
      previousStatus,
      newStatus: dto.status,
      methodLabel: "Koreksi manual",
      reason: dto.reason,
    });

    await recomputeStreak(record.userId);

    const [updated] = await db.select().from(attendanceRecords).where(eq(attendanceRecords.id, id));
    return NextResponse.json(buildRecords([updated])[0]);
  } catch (err) {
    return errorResponse(err);
  }
}
