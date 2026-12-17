import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  attendanceCodeAttempts,
  attendanceCodes,
  attendanceRecords,
  attendanceSessions,
  meetingParticipants,
  meetings,
  systemSettings,
} from "@/lib/db/schema";
import type { CheckinResult } from "@/lib/types";
import { AppError, Errors } from "@/server/errors";
import { hashSecret } from "@/server/crypto";
import { buildMeetings, buildRecords, defaultSettings } from "@/server/serialize";
import type { Actor } from "@/server/http";
import { databaseTime } from "@/server/meeting-lock";
import { rateLimit } from "@/server/rate-limit";
import { recomputeStreaks } from "@/server/streak";

export type CheckinMethod = "qr" | "token";

export interface CheckinInput {
  method: CheckinMethod;
  credential: string;
  meetingId?: string;
  actor: Actor;
  request: Request;
}

export async function performCheckin(input: CheckinInput): Promise<CheckinResult> {
  const db = getDb();
  const { actor, method } = input;
  if (actor.role !== "member") throw Errors.forbidden("Check-in hanya untuk anggota.");
  if (!rateLimit(`checkin:${actor.userId}`, 10, 60_000)) {
    throw new AppError("RATE_LIMITED", "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.", 429);
  }

  const invalid = new AppError(
    "TOKEN_INVALID",
    method === "qr" ? "QR tidak dikenali. Pindai kode dari admin pertemuan."
      : "Token tidak cocok. Periksa kembali kode dari admin pertemuan.",
    400
  );
  const credential = method === "token" ? input.credential.replace(/\s+/g, "") : input.credential.trim();
  if (method === "token") {
    const [row] = await db.select().from(systemSettings).limit(1);
    if (credential.length !== (row ?? defaultSettings()).backupTokenLength) throw invalid;
  }

  // Resolve only the lock target here. Never trust status or expiry read
  // before the lock: an admin may be rotating codes while we wait.
  const [target] = await db
    .select({ meetingId: attendanceSessions.meetingId, codeId: attendanceCodes.id })
    .from(attendanceCodes)
    .innerJoin(attendanceSessions, eq(attendanceSessions.id, attendanceCodes.sessionId))
    .where(and(
      eq(attendanceCodes.codeType, method === "qr" ? "qr" : "backup_token"),
      eq(attendanceCodes.secretHash, hashSecret(credential))
    ));
  if (!target) throw invalid;
  if (input.meetingId && target.meetingId !== input.meetingId) {
    throw new AppError("SESSION_MISMATCH", "Kode ini bukan untuk pertemuan tersebut.", 400);
  }

  const { meetingId } = target;
  const result = await db.transaction(async (tx) => {
    // Other members can check in concurrently, but session/roster mutations
    // and finalization must wait until the record and audit are committed.
    const [meeting] = await tx.select().from(meetings)
      .where(eq(meetings.id, meetingId)).for("share");
    if (!meeting) throw invalid;
    const [match] = await tx.select({
      session: attendanceSessions, expiresAt: attendanceCodes.expiresAt, revokedAt: attendanceCodes.revokedAt,
    }).from(attendanceCodes)
      .innerJoin(attendanceSessions, eq(attendanceSessions.id, attendanceCodes.sessionId))
      .where(and(eq(attendanceCodes.id, target.codeId), eq(attendanceSessions.meetingId, meetingId)));
    if (!match) throw invalid;
    const { session } = match;
    const [participant] = await tx.select().from(meetingParticipants).where(and(
      eq(meetingParticipants.meetingId, meetingId), eq(meetingParticipants.userId, actor.userId)
    ));
    if (!participant) throw new AppError("NOT_PARTICIPANT", "Kamu bukan peserta pertemuan ini.", 403);

    const now = await databaseTime(tx);
    if (meeting.status !== "ongoing" || session.status !== "open" ||
        now >= meeting.endsAt || now >= session.checkinClosesAt) {
      throw Errors.conflict("SESSION_CLOSED", "Sesi absensi sudah ditutup.");
    }
    if (match.revokedAt || now >= match.expiresAt) {
      await tx.insert(attendanceCodeAttempts).values({
        sessionId: session.id, userId: actor.userId, succeeded: false,
      });
      return null; // Commit the failed attempt before returning 410.
    }
    if (now < session.checkinOpensAt) {
      throw Errors.conflict("SESSION_NOT_OPEN", "Waktu check-in belum dibuka.");
    }

    // The conditional upsert also covers two devices checking in over an
    // existing excused/pending record. The second write must be a no-op.
    const status = now <= session.lateAfter ? "present" : "late";
    const [record] = await tx.insert(attendanceRecords)
      .values({ meetingId, userId: actor.userId, status, checkinMethod: method, checkedInAt: now })
      .onConflictDoUpdate({
        target: [attendanceRecords.meetingId, attendanceRecords.userId],
        set: {
          status, checkinMethod: method, checkedInAt: now, updatedAt: now,
          recordedBy: null, adminNote: null,
        },
        setWhere: notInArray(attendanceRecords.status, ["present", "late"]),
      }).returning();
    if (!record) {
      throw Errors.conflict("ALREADY_CHECKED_IN", "Kamu sudah tercatat check-in untuk pertemuan ini.");
    }
    await tx.insert(attendanceCodeAttempts).values({
      sessionId: session.id, userId: actor.userId, succeeded: true,
    });
    const [streak] = await recomputeStreaks([actor.userId], tx);
    return {
      record: buildRecords([record])[0],
      meeting: buildMeetings([meeting], [participant], [])[0],
      newStreak: streak.currentStreak,
    };
  });

  if (!result) {
    throw new AppError("TOKEN_EXPIRED", "Token atau QR sudah kedaluwarsa. Minta kode terbaru ke admin.", 410);
  }
  return result;
}
