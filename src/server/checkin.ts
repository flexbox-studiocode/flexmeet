import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  attendanceCodes,
  attendanceRecords,
  attendanceSessions,
  attendanceCodeAttempts,
  leaveRequests,
  meetingParticipants,
  meetings,
} from "@/lib/db/schema";
import type { AttendanceRecord, CheckinResult, Meeting } from "@/lib/types";
import { AppError } from "@/server/errors";
import { hashSecret } from "@/server/crypto";
import { buildMeetings, buildRecords } from "@/server/serialize";
import type { Actor } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { calculateMemberStreak } from "@/lib/streak";

export type CheckinMethod = "qr" | "token";

export interface CheckinInput {
  method: CheckinMethod;
  credential: string;
  meetingId?: string;
  actor: Actor;
  request: Request;
}

/** Resolve the open session for the credential, then validate the secret. */
async function resolveSession(
  input: CheckinInput
): Promise<{ sessionId: string; meetingId: string }> {
  const db = getDb();
  const now = new Date();

  // Rate limit: 10 attempts per minute per user
  const key = `checkin:${input.actor.userId}`;
  if (!rateLimit(key, 10, 60_000)) {
    throw new AppError(
      "RATE_LIMITED",
      "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.",
      429
    );
  }

  const secretHash = hashSecret(input.credential.trim());

  // Find an active, unexpired code matching the credential hash
  const codeType = input.method === "qr" ? "qr" : "backup_token";
  const [code] = await db
    .select()
    .from(attendanceCodes)
    .where(
      and(
        eq(attendanceCodes.codeType, codeType),
        eq(attendanceCodes.secretHash, secretHash),
        isNull(attendanceCodes.revokedAt),
        gt(attendanceCodes.expiresAt, now)
      )
    )
    .limit(1);

  if (!code) {
    // Was there a matching but expired/revoked code? Give the precise error.
    const [anyCode] = await db
      .select()
      .from(attendanceCodes)
      .where(
        and(eq(attendanceCodes.codeType, codeType), eq(attendanceCodes.secretHash, secretHash))
      )
      .limit(1);

    if (anyCode) {
      // Record the failed attempt for audit.
      await db.insert(attendanceCodeAttempts).values({
        sessionId: anyCode.sessionId,
        userId: input.actor.userId,
        succeeded: false,
      });
      throw new AppError(
        "TOKEN_EXPIRED",
        "Token atau QR sudah kedaluwarsa. Minta kode terbaru ke admin.",
        410
      );
    }

    throw new AppError(
      "TOKEN_INVALID",
      "Token tidak cocok. Periksa kembali kode dari admin pertemuan.",
      400
    );
  }

  // Session must be open
  const [session] = await db
    .select()
    .from(attendanceSessions)
    .where(eq(attendanceSessions.id, code.sessionId))
    .limit(1);

  if (!session || session.status !== "open") {
    throw new AppError("SESSION_CLOSED", "Sesi absensi sudah ditutup.", 409);
  }

  // Optional meetingId cross-check
  if (input.meetingId && session.meetingId !== input.meetingId) {
    throw new AppError("SESSION_MISMATCH", "Kode ini bukan untuk pertemuan tersebut.", 400);
  }

  // Check-in window (server time decides present vs late)
  if (now < session.checkinOpensAt) {
    throw new AppError(
      "SESSION_NOT_OPEN",
      "Waktu check-in belum dibuka.",
      409
    );
  }
  if (now > session.checkinClosesAt) {
    throw new AppError("SESSION_CLOSED", "Waktu check-in sudah berakhir.", 409);
  }

  return { sessionId: session.id, meetingId: session.meetingId };
}

export async function performCheckin(input: CheckinInput): Promise<CheckinResult> {
  const db = getDb();
  const { actor } = input;

  const { sessionId, meetingId } = await resolveSession(input);

  // Participant check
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

  if (!part) {
    throw new AppError(
      "NOT_PARTICIPANT",
      "Kamu bukan peserta pertemuan ini.",
      403
    );
  }

  // Duplicate guard
  const [existing] = await db
    .select()
    .from(attendanceRecords)
    .where(
      and(
        eq(attendanceRecords.meetingId, meetingId),
        eq(attendanceRecords.userId, actor.userId)
      )
    )
    .limit(1);

  if (existing && (existing.status === "present" || existing.status === "late")) {
    throw new AppError(
      "ALREADY_CHECKED_IN",
      "Kamu sudah tercatat check-in untuk pertemuan ini.",
      409
    );
  }

  const [session] = await db
    .select()
    .from(attendanceSessions)
    .where(eq(attendanceSessions.id, sessionId))
    .limit(1);

  // Server time decides present vs late
  const now = new Date();
  const status = now <= session.lateAfter ? "present" : "late";

  let recordRow;
  if (existing) {
    [recordRow] = await db
      .update(attendanceRecords)
      .set({
        status,
        checkinMethod: input.method,
        checkedInAt: now,
        recordedBy: null,
        adminNote: null,
        updatedAt: now,
      })
      .where(eq(attendanceRecords.id, existing.id))
      .returning();
  } else {
    [recordRow] = await db
      .insert(attendanceRecords)
      .values({
        meetingId,
        userId: actor.userId,
        status,
        checkinMethod: input.method,
        checkedInAt: now,
      })
      .returning();
  }

  // Withdraw any pending leave request for this meeting
  await db
    .update(leaveRequests)
    .set({ status: "withdrawn", updatedAt: now })
    .where(
      and(
        eq(leaveRequests.meetingId, meetingId),
        eq(leaveRequests.userId, actor.userId),
        eq(leaveRequests.status, "pending")
      )
    );

  // Audit attempt
  await db.insert(attendanceCodeAttempts).values({
    sessionId,
    userId: actor.userId,
    succeeded: true,
  });

  // Meeting DTO for the response
  const [meetingRow] = await db
    .select()
    .from(meetings)
    .where(eq(meetings.id, meetingId))
    .limit(1);
  const participants = await db
    .select()
    .from(meetingParticipants)
    .where(eq(meetingParticipants.meetingId, meetingId));

  const [meetingDto] = buildMeetings([meetingRow], participants, []);

  // Recalculate streak for this member (server-side authoritative)
  const memberMeetings = await db
    .select()
    .from(meetings)
    .where(eq(meetings.countsForStreak, true));
  const memberRecords = await db
    .select()
    .from(attendanceRecords)
    .where(eq(attendanceRecords.userId, actor.userId));
  const memberParticipants = await db
    .select()
    .from(meetingParticipants)
    .where(eq(meetingParticipants.userId, actor.userId));

  const allMeetingDtos = buildMeetings(memberMeetings, memberParticipants, []);
  const streak = calculateMemberStreak(
    actor.userId,
    allMeetingDtos,
    buildRecords(memberRecords)
  );

  const record: AttendanceRecord = buildRecords([recordRow])[0]!;

  return {
    record,
    meeting: meetingDto as Meeting,
    newStreak: streak.currentStreak,
  };
}
