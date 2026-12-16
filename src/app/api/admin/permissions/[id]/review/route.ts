import "server-only";
import { NextResponse } from "next/server";
import { and, eq, gte, inArray, lte, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  attendanceSessions,
  auditLogs,
  leaveRequests,
  meetingParticipants,
  meetings,
  user,
} from "@/lib/db/schema";
import type { AttendanceStatus } from "@/lib/types";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { buildLeaves } from "@/server/serialize";
import { recomputeStreak } from "@/server/streak";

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

/** Inclusive WIB range for a `YYYY-MM-DD` period. */
function periodBounds(startDate: string, endDate: string) {
  return {
    from: new Date(`${startDate}T00:00:00+07:00`),
    to: new Date(`${endDate}T23:59:59.999+07:00`),
  };
}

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

    const now = new Date();
    let auditMeetingId: string | null = leave.meetingId;
    let auditMetadata: Record<string, unknown> | null = null;
    const changes: CorrectionChange[] = [];

    const correctRecord = async (
      tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
      record: typeof attendanceRecords.$inferSelect,
      to: AttendanceStatus
    ) => {
      const isTimed = to === "present" || to === "late";
      await tx
        .update(attendanceRecords)
        .set({
          status: to,
          // Leaving a timed status means the check-in data no longer applies.
          ...(isTimed
            ? {}
            : { checkedInAt: null, checkinMethod: null }),
          recordedBy: actor.userId,
          adminNote: dto.correctionReason ?? dto.reviewNote ?? null,
          updatedAt: now,
        })
        .where(eq(attendanceRecords.id, record.id));
      changes.push({ meetingId: record.meetingId, from: record.status, to });
    };

    // Decision, attendance records and audit must all land together. If any step
    // fails the whole review is rolled back, so a leave can never be "approved"
    // while its attendance records still say something else.
    await db.transaction(async (tx) => {
      await tx
        .update(leaveRequests)
        .set({
          status: dto.decision,
          reviewedBy: actor.userId,
          reviewedAt: now,
          reviewNote: dto.reviewNote ?? null,
          updatedAt: now,
        })
        .where(eq(leaveRequests.id, id));

      if (leave.requestType === "period" && leave.startDate && leave.endDate) {
        const { from, to } = periodBounds(leave.startDate, leave.endDate);
        const required = await tx
          .select({ meetingId: meetings.id })
          .from(meetings)
          .innerJoin(
            meetingParticipants,
            and(
              eq(meetingParticipants.meetingId, meetings.id),
              eq(meetingParticipants.userId, leave.userId)
            )
          )
          .where(
            and(
              gte(meetings.startsAt, from),
              lte(meetings.startsAt, to),
              ne(meetings.status, "cancelled")
            )
          );
        const meetingIds = required.map((row) => row.meetingId);
        auditMeetingId = null;
        auditMetadata = {
          requestType: "period",
          startDate: leave.startDate,
          endDate: leave.endDate,
          meetingIds,
        };

        const records =
          meetingIds.length > 0
            ? await tx
                .select()
                .from(attendanceRecords)
                .where(
                  and(
                    eq(attendanceRecords.userId, leave.userId),
                    inArray(attendanceRecords.meetingId, meetingIds)
                  )
                )
            : [];
        const recordByMeeting = new Map(
          records.map((record) => [record.meetingId, record])
        );

        if (dto.attendanceAction) {
          // Explicit correction: apply the chosen status to every affected
          // meeting, including ones the member already attended.
          for (const meetingId of meetingIds) {
            const existing = recordByMeeting.get(meetingId);
            if (existing) {
              await correctRecord(tx, existing, dto.attendanceAction);
            } else {
              const [created] = await tx
                .insert(attendanceRecords)
                .values({
                  meetingId,
                  userId: leave.userId,
                  status: dto.attendanceAction,
                  recordedBy: actor.userId,
                  adminNote: dto.correctionReason ?? null,
                })
                .onConflictDoNothing()
                .returning();
              changes.push({
                meetingId,
                from: null,
                to: dto.attendanceAction,
              });
              void created;
            }
          }
        } else if (dto.decision === "approved") {
          for (const meetingId of meetingIds) {
            const existing = recordByMeeting.get(meetingId);
            // Present/late is authoritative: a late approval never erases it.
            if (existing?.status === "present" || existing?.status === "late") {
              continue;
            }
            if (existing) {
              await tx
                .update(attendanceRecords)
                .set({ status: "excused", updatedAt: now })
                .where(eq(attendanceRecords.id, existing.id));
            } else {
              await tx
                .insert(attendanceRecords)
                .values({
                  meetingId,
                  userId: leave.userId,
                  status: "excused",
                  recordedBy: actor.userId,
                  adminNote: dto.reviewNote || "Izin periode disetujui",
                })
                .onConflictDoNothing();
            }
          }
        }
      } else {
        const meetingId = leave.meetingId!;
        const [existingRecord] = await tx
          .select()
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.meetingId, meetingId),
              eq(attendanceRecords.userId, leave.userId)
            )
          )
          .limit(1);

        const [session] = await tx
          .select()
          .from(attendanceSessions)
          .where(eq(attendanceSessions.meetingId, meetingId))
          .limit(1);

        if (dto.attendanceAction) {
          if (existingRecord) {
            await correctRecord(tx, existingRecord, dto.attendanceAction);
          } else {
            await tx
              .insert(attendanceRecords)
              .values({
                meetingId,
                userId: leave.userId,
                status: dto.attendanceAction,
                recordedBy: actor.userId,
                adminNote: dto.correctionReason ?? null,
              })
              .onConflictDoNothing();
            changes.push({ meetingId, from: null, to: dto.attendanceAction });
          }
        } else if (dto.decision === "approved") {
          // Never overwrite an actual check-in.
          if (
            existingRecord &&
            existingRecord.status !== "present" &&
            existingRecord.status !== "late"
          ) {
            await tx
              .update(attendanceRecords)
              .set({ status: "excused", updatedAt: now })
              .where(eq(attendanceRecords.id, existingRecord.id));
          } else if (!existingRecord) {
            await tx
              .insert(attendanceRecords)
              .values({
                meetingId,
                userId: leave.userId,
                status: "excused",
                recordedBy: actor.userId,
                adminNote: dto.reviewNote || "Izin disetujui",
              })
              .onConflictDoNothing();
          }
        } else if (dto.decision === "rejected" && session?.status === "closed") {
          // Rejection only finalizes a still-open placeholder; a recorded
          // present/late is never rewritten.
          if (
            existingRecord &&
            existingRecord.status !== "present" &&
            existingRecord.status !== "late"
          ) {
            await tx
              .update(attendanceRecords)
              .set({ status: "absent", updatedAt: now })
              .where(eq(attendanceRecords.id, existingRecord.id));
          } else if (existingRecord) {
            throw Errors.conflict("ALREADY_CHECKED_IN", "Tidak dapat menolak izin karena peserta sudah check-in.");
          }
        }
      }

      // Store the before/after values on the leave row itself for auditing.
      const primary = changes[0] ?? null;
      await tx
        .update(leaveRequests)
        .set({
          attendanceAction: dto.attendanceAction ?? null,
          previousAttendanceStatus: primary?.from ?? null,
          newAttendanceStatus: primary?.to ?? null,
          updatedAt: now,
        })
        .where(eq(leaveRequests.id, id));

      const [target] = await tx
        .select({ name: user.name })
        .from(user)
        .where(eq(user.id, leave.userId))
        .limit(1);

      await tx.insert(auditLogs).values({
        actorId: actor.userId,
        action: dto.decision === "approved" ? "permission.approved" : "permission.rejected",
        entityType: "permission",
        entityId: id,
        meetingId: auditMeetingId,
        targetUserName: target?.name ?? null,
        reason:
          dto.correctionReason ||
          dto.reviewNote ||
          (dto.decision === "approved"
            ? "Pengajuan izin disetujui."
            : "Pengajuan izin ditolak."),
        metadata: {
          ...(auditMetadata ?? {}),
          changes,
          attendanceAction: dto.attendanceAction ?? null,
        },
      });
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
