import "server-only";
import { NextResponse } from "next/server";
import { and, eq, gte, inArray, lte, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { attendanceRecords, leaveRequests, meetingParticipants, meetings } from "@/lib/db/schema";
import { isValidCalendarDate } from "@/lib/datetime";
import { getActor, errorResponse, readJson, Errors } from "@/server/http";
import { saveEvidenceFromDataUrl, deleteEvidence } from "@/server/evidence";
import { buildLeaves } from "@/server/serialize";

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.");

const schema = z
  .object({
    requestType: z.enum(["meeting", "period"]).optional(),
    meetingId: z.string().min(1, "Pilih pertemuan terlebih dahulu.").optional(),
    startDate: dateField.optional(),
    endDate: dateField.optional(),
    reason: z.string().trim().min(4, "Alasan wajib diisi (minimal 4 karakter).").max(200),
    description: z.string().trim().max(500).optional(),
    evidenceName: z.string().max(255).nullish(),
    evidencePreviewUrl: z.string().nullish(),
  })
  .superRefine((dto, ctx) => {
    const requestType = dto.requestType ?? "meeting";
    if (requestType === "meeting") {
      if (!dto.meetingId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["meetingId"],
          message: "Pilih pertemuan terlebih dahulu.",
        });
      }
      return;
    }
    if (!dto.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startDate"],
        message: "Tanggal mulai wajib diisi.",
      });
    } else if (!isValidCalendarDate(dto.startDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startDate"],
        message: "Tanggal mulai tidak valid.",
      });
    }
    if (!dto.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "Tanggal selesai wajib diisi.",
      });
    } else if (!isValidCalendarDate(dto.endDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "Tanggal selesai tidak valid.",
      });
    }
    if (
      dto.startDate &&
      dto.endDate &&
      isValidCalendarDate(dto.startDate) &&
      isValidCalendarDate(dto.endDate) &&
      dto.endDate < dto.startDate
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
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

/** Meetings the member is required to attend inside the period. */
async function requiredMeetingsInPeriod(
  db: ReturnType<typeof getDb>,
  userId: string,
  startDate: string,
  endDate: string
) {
  const { from, to } = periodBounds(startDate, endDate);
  return db
    .select({ meetingId: meetings.id })
    .from(meetings)
    .innerJoin(
      meetingParticipants,
      and(
        eq(meetingParticipants.meetingId, meetings.id),
        eq(meetingParticipants.userId, userId)
      )
    )
    .where(
      and(
        gte(meetings.startsAt, from),
        lte(meetings.startsAt, to),
        ne(meetings.status, "cancelled")
      )
    );
}

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await getActor(request);
    const dto = await readJson(request, schema);
    const db = getDb();
    const requestType = dto.requestType ?? "meeting";

    // Present/late members cannot ask for leave: they already attended.
    const assertNotCheckedIn = async (meetingIds: string[]) => {
      if (meetingIds.length === 0) return;
      const [record] = await db
        .select({ id: attendanceRecords.id })
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.userId, actor.userId),
            inArray(attendanceRecords.meetingId, meetingIds),
            inArray(attendanceRecords.status, ["present", "late"])
          )
        )
        .limit(1);
      if (record) {
        throw Errors.conflict(
          "ALREADY_CHECKED_IN",
          "Kamu sudah tercatat check-in pada pertemuan di rentang ini sehingga tidak dapat mengajukan izin."
        );
      }
    };

    let leaveId: string | null = null;
    let existingLeave: typeof leaveRequests.$inferSelect | undefined;

    if (requestType === "period") {
      const startDate = dto.startDate!;
      const endDate = dto.endDate!;

      const required = await requiredMeetingsInPeriod(
        db,
        actor.userId,
        startDate,
        endDate
      );
      if (required.length === 0) {
        throw Errors.forbidden(
          "Kamu tidak memiliki pertemuan pada rentang tanggal tersebut."
        );
      }

      await assertNotCheckedIn(required.map((row) => row.meetingId));

      // Overlap guard: one live period request per overlapping range.
      const [overlap] = await db
        .select({ id: leaveRequests.id, status: leaveRequests.status })
        .from(leaveRequests)
        .where(
          and(
            eq(leaveRequests.userId, actor.userId),
            eq(leaveRequests.requestType, "period"),
            inArray(leaveRequests.status, ["pending", "approved"]),
            lte(leaveRequests.startDate, endDate),
            gte(leaveRequests.endDate, startDate)
          )
        )
        .limit(1);
      if (overlap) {
        throw Errors.conflict(
          "OVERLAPPING_PERIOD",
          overlap.status === "approved"
            ? "Izin periode untuk rentang tanggal ini sudah disetujui."
            : "Sudah ada pengajuan izin periode yang menunggu tinjauan untuk rentang tanggal ini."
        );
      }
    } else {
      const meetingId = dto.meetingId!;

      const [meeting] = await db
        .select()
        .from(meetings)
        .where(eq(meetings.id, meetingId))
        .limit(1);
      if (!meeting) throw Errors.notFound("Pertemuan tidak ditemukan.");

      const [part] = await db
        .select()
        .from(meetingParticipants)
        .where(
          and(
            eq(meetingParticipants.meetingId, meetingId),
            eq(meetingParticipants.userId, actor.userId)
          )
        )
        .limit(1);
      if (!part) throw Errors.forbidden("Kamu bukan peserta pertemuan ini.");

      await assertNotCheckedIn([meetingId]);

      [existingLeave] = await db
        .select()
        .from(leaveRequests)
        .where(
          and(
            eq(leaveRequests.meetingId, meetingId),
            eq(leaveRequests.userId, actor.userId)
          )
        )
        .limit(1);

      if (existingLeave?.status === "approved") {
        throw Errors.conflict("ALREADY_APPROVED", "Izin untuk pertemuan ini sudah disetujui.");
      }
    }

    // Store optional evidence privately (data URL from the browser preview). If
    // the DB write that follows fails, remove the just-written file so it is
    // not orphaned on disk.
    const stored = await saveEvidenceFromDataUrl(dto.evidencePreviewUrl);
    const now = new Date();

    try {
      if (existingLeave) {
        leaveId = existingLeave.id;
        await db
          .update(leaveRequests)
          .set({
            reason: dto.reason,
            description: dto.description ?? null,
            // Only overwrite evidence when a new file was provided.
            ...(stored
              ? {
                  evidencePath: stored.storedName,
                  evidenceName: dto.evidenceName ?? existingLeave.evidenceName,
                  evidenceMimeType: stored.mimeType,
                  evidenceSize: stored.size,
                }
              : {}),
            status: "pending",
            reviewedBy: null,
            reviewedAt: null,
            reviewNote: null,
            updatedAt: now,
          })
          .where(eq(leaveRequests.id, leaveId));
        // Remove the superseded file only after the row now points at the new one,
        // so a failed update can never lose the evidence the row still references.
        if (stored && existingLeave.evidencePath) {
          try {
            await deleteEvidence(existingLeave.evidencePath);
          } catch (err) {
            console.warn(
              "[flexmeet] superseded evidence cleanup failed:",
              err instanceof Error ? err.message : err
            );
          }
        }
      } else {
        const [created] = await db
          .insert(leaveRequests)
          .values({
            requestType,
            meetingId: requestType === "meeting" ? dto.meetingId! : null,
            startDate: requestType === "period" ? dto.startDate! : null,
            endDate: requestType === "period" ? dto.endDate! : null,
            userId: actor.userId,
            reason: dto.reason,
            description: dto.description ?? null,
            evidencePath: stored?.storedName ?? null,
            evidenceName: stored ? dto.evidenceName ?? "bukti" : null,
            evidenceMimeType: stored?.mimeType ?? null,
            evidenceSize: stored?.size ?? null,
            status: "pending",
          })
          .returning({ id: leaveRequests.id });
        leaveId = created.id;
      }
    } catch (err) {
      // The row was never written — drop the orphaned file and rethrow.
      if (stored) await deleteEvidence(stored.storedName).catch(() => {});
      throw err;
    }

    const [row] = await db.select().from(leaveRequests).where(eq(leaveRequests.id, leaveId));
    return NextResponse.json(buildLeaves([row], new Map())[0], { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
