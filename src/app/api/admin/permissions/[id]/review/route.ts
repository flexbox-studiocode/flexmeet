import "server-only";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { attendanceRecords, attendanceSessions, leaveRequests, user } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { buildLeaves } from "@/server/serialize";
import { logAudit } from "@/server/audit";
import { recomputeStreak } from "@/server/streak";

const schema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().max(400).optional(),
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

    const [leave] = await db
      .select()
      .from(leaveRequests)
      .where(eq(leaveRequests.id, id))
      .limit(1);
    if (!leave) throw Errors.notFound("Pengajuan izin tidak ditemukan.");
    if (leave.status !== "pending") {
      throw Errors.conflict("NOT_PENDING", "Pengajuan ini sudah ditinjau.");
    }

    const now = new Date();
    await db
      .update(leaveRequests)
      .set({
        status: dto.decision,
        reviewedBy: actor.userId,
        reviewedAt: now,
        reviewNote: dto.reviewNote ?? null,
        updatedAt: now,
      })
      .where(eq(leaveRequests.id, id));

    const [existingRecord] = await db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.meetingId, leave.meetingId),
          eq(attendanceRecords.userId, leave.userId)
        )
      )
      .limit(1);

    const [session] = await db
      .select()
      .from(attendanceSessions)
      .where(eq(attendanceSessions.meetingId, leave.meetingId))
      .limit(1);

    if (dto.decision === "approved") {
      if (existingRecord) {
        await db
          .update(attendanceRecords)
          .set({ status: "excused", updatedAt: now })
          .where(eq(attendanceRecords.id, existingRecord.id));
      } else {
        await db.insert(attendanceRecords).values({
          meetingId: leave.meetingId,
          userId: leave.userId,
          status: "excused",
          recordedBy: actor.userId,
          adminNote: dto.reviewNote || "Izin disetujui",
        });
      }
    } else if (dto.decision === "rejected" && session?.status === "closed") {
      if (existingRecord) {
        await db
          .update(attendanceRecords)
          .set({ status: "absent", updatedAt: now })
          .where(eq(attendanceRecords.id, existingRecord.id));
      }
    }

    const [target] = await db.select().from(user).where(eq(user.id, leave.userId)).limit(1);

    await logAudit({
      actorId: actor.userId,
      action: dto.decision === "approved" ? "permission.approved" : "permission.rejected",
      entityType: "permission",
      entityId: id,
      meetingId: leave.meetingId,
      targetUserName: target?.name ?? null,
      reason:
        dto.reviewNote ||
        (dto.decision === "approved"
          ? "Pengajuan izin disetujui."
          : "Pengajuan izin ditolak."),
    });

    await recomputeStreak(leave.userId);

    const [updated] = await db.select().from(leaveRequests).where(eq(leaveRequests.id, id));
    const names = new Map<string, string>();
    names.set(actor.userId, actor.name);
    return NextResponse.json(buildLeaves([updated], names)[0]);
  } catch (err) {
    return errorResponse(err);
  }
}
