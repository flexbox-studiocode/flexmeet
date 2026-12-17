import "server-only";
import { NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  auditLogs,
  leaveRequests,
  user,
} from "@/lib/db/schema";
import type { AttendanceStatus } from "@/lib/types";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { buildLeaves } from "@/server/serialize";
import { lockLeaveMeetings, resolvePending } from "@/server/leave-meetings";
import { recomputeStreaks } from "@/server/streak";

const schema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    reviewNote: z.string().trim().max(400).optional(),
    /**
     * Explicit, admin-chosen attendance correction. Omitted means "leave the
     * attendance record exactly as it is": approving a leave never silently
     * turns an existing present/late into excused.
     */
    attendanceAction: z
      .enum(["present", "late", "excused", "absent", "pending_review"])
      .optional(),
    /** Required whenever `attendanceAction` is set, so the change is explained. */
    correctionReason: z.string().trim().min(4).max(400).optional(),
  })
  .superRefine((dto, ctx) => {
    if (dto.attendanceAction && !dto.correctionReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["correctionReason"],
        message: "Alasan koreksi kehadiran wajib diisi.",
      });
    }
  });

interface CorrectionChange {
  meetingId: string;
  from: AttendanceStatus | null;
  to: AttendanceStatus;
}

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

    const updated = await db.transaction(async tx => {
      const events = await lockLeaveMeetings(tx, leave);
      const now = new Date();
      const [decision] = await tx.update(leaveRequests).set({
        status: dto.decision, reviewedBy: actor.userId, reviewedAt: now,
        reviewNote: dto.reviewNote ?? null, updatedAt: now,
      }).where(and(eq(leaveRequests.id, id), eq(leaveRequests.status, "pending"),
        sql`date_trunc('milliseconds', ${leaveRequests.updatedAt}) = ${leave.updatedAt.toISOString()}::timestamptz`)).returning();
      if (!decision) throw Errors.conflict("NOT_PENDING", "Pengajuan berubah. Muat ulang sebelum meninjau.");
      const meetingIds = events.map(m => m.id);
      const records = await tx.select().from(attendanceRecords).where(and(
        eq(attendanceRecords.userId, leave.userId), inArray(attendanceRecords.meetingId, meetingIds)
      ));
      const byMeeting = new Map(records.map(r => [r.meetingId, r]));
      const changes: CorrectionChange[] = [];
      const [target] = await tx.select({ name: user.name }).from(user).where(eq(user.id, leave.userId));

      for (const meeting of events) {
        const previous = byMeeting.get(meeting.id);
        // A decision alone never overwrites an actual check-in.
        if (!dto.attendanceAction) {
          if (previous?.status === "present" || previous?.status === "late") continue;
          if (dto.decision === "rejected") {
            if (previous?.status === "pending_review") await resolvePending(tx, leave.userId, meeting);
            continue;
          }
        }
        const status = dto.attendanceAction ?? "excused";
        const timed = status === "present" || status === "late";
        const values = {
          status, recordedBy: actor.userId, updatedAt: now,
          adminNote: dto.correctionReason ?? dto.reviewNote ?? "Izin disetujui",
          checkedInAt: timed ? previous?.checkedInAt ?? now : null,
          checkinMethod: timed ? previous?.checkinMethod ?? ("manual" as const) : null,
        };
        const [row] = await tx.insert(attendanceRecords).values({
          ...values, userId: leave.userId, meetingId: meeting.id,
        }).onConflictDoUpdate({
          target: [attendanceRecords.meetingId, attendanceRecords.userId], set: values,
        }).returning();
        if (dto.attendanceAction) {
          changes.push({ meetingId: meeting.id, from: previous?.status ?? null, to: status });
          await tx.insert(auditLogs).values({
            actorId: actor.userId, action: "attendance.corrected", entityType: "attendance",
            entityId: row.id, meetingId: meeting.id, targetUserName: target?.name,
            previousStatus: previous?.status, newStatus: status,
            reason: dto.correctionReason, methodLabel: "Koreksi saat meninjau izin",
          });
        }
      }
      const [result] = await tx.update(leaveRequests).set({
        attendanceAction: dto.attendanceAction ?? null,
        previousAttendanceStatus: changes[0]?.from ?? null,
        newAttendanceStatus: changes[0]?.to ?? null,
      }).where(eq(leaveRequests.id, id)).returning();
      await tx.insert(auditLogs).values({
        actorId: actor.userId, action: dto.decision === "approved" ? "permission.approved" : "permission.rejected",
        entityType: "permission", entityId: id, meetingId: leave.meetingId, targetUserName: target?.name,
        reason: dto.correctionReason || dto.reviewNote || (dto.decision === "approved" ? "Pengajuan izin disetujui." : "Pengajuan izin ditolak."),
        metadata: { requestType: leave.requestType, startDate: leave.startDate, endDate: leave.endDate,
          meetingIds, changes, attendanceAction: dto.attendanceAction ?? null },
      });
      await recomputeStreaks([leave.userId], tx);
      return result;
    });
    const names = new Map<string, string>();
    names.set(actor.userId, actor.name);
    return NextResponse.json(buildLeaves([updated], names)[0]);
  } catch (err) {
    return errorResponse(err);
  }
}
