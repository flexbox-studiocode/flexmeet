import "server-only";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { attendanceRecords, leaveRequests, meetingParticipants, meetings } from "@/lib/db/schema";
import { getActor, errorResponse, readJson, Errors } from "@/server/http";
import { saveEvidenceFromDataUrl, deleteEvidence } from "@/server/evidence";
import { buildLeaves } from "@/server/serialize";

const schema = z.object({
  meetingId: z.string().min(1, "Pilih pertemuan terlebih dahulu."),
  reason: z.string().trim().min(4, "Alasan wajib diisi (minimal 4 karakter).").max(200),
  description: z.string().trim().max(500).optional(),
  evidenceName: z.string().max(255).nullish(),
  evidencePreviewUrl: z.string().nullish(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await getActor(request);
    const dto = await readJson(request, schema);
    const db = getDb();

    const [meeting] = await db
      .select()
      .from(meetings)
      .where(eq(meetings.id, dto.meetingId))
      .limit(1);
    if (!meeting) throw Errors.notFound("Pertemuan tidak ditemukan.");

    const [part] = await db
      .select()
      .from(meetingParticipants)
      .where(
        and(
          eq(meetingParticipants.meetingId, dto.meetingId),
          eq(meetingParticipants.userId, actor.userId)
        )
      )
      .limit(1);
    if (!part) throw Errors.forbidden("Kamu bukan peserta pertemuan ini.");

    const [already] = await db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.meetingId, dto.meetingId),
          eq(attendanceRecords.userId, actor.userId)
        )
      )
      .limit(1);
    if (already && (already.status === "present" || already.status === "late")) {
      throw Errors.conflict(
        "ALREADY_CHECKED_IN",
        "Kamu sudah tercatat check-in untuk pertemuan ini sehingga tidak dapat mengajukan izin."
      );
    }

    const [existingLeave] = await db
      .select()
      .from(leaveRequests)
      .where(
        and(
          eq(leaveRequests.meetingId, dto.meetingId),
          eq(leaveRequests.userId, actor.userId)
        )
      )
      .limit(1);

    if (existingLeave?.status === "approved") {
      throw Errors.conflict("ALREADY_APPROVED", "Izin untuk pertemuan ini sudah disetujui.");
    }

    // Store optional evidence privately (data URL from the browser preview). If
    // the DB write that follows fails, remove the just-written file so it is
    // not orphaned on disk.
    const stored = await saveEvidenceFromDataUrl(dto.evidencePreviewUrl);
    const now = new Date();

    let leaveId: string;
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
            meetingId: dto.meetingId,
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
