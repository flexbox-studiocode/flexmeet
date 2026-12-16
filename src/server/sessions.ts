import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  attendanceCodes,
  attendanceRecords,
  attendanceSessions,
  leaveRequests,
  meetingParticipants,
  meetings,
  systemSettings,
} from "@/lib/db/schema";
import type { AttendanceSession } from "@/lib/types";
import type { Actor } from "@/server/http";
import { Errors } from "@/server/errors";
import { encryptSecret, hashSecret, randomNumericToken, randomToken } from "@/server/crypto";
import { buildSessions, defaultSettings } from "@/server/serialize";
import { logAudit } from "@/server/audit";
import { recomputeStreak } from "@/server/streak";
import type { Database } from "@/lib/db";

/** A Drizzle executor: either the root db handle or a transaction handle. */
type DbExecutor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

async function getTokenLength(): Promise<number> {
  const db = getDb();
  const [row] = await db.select().from(systemSettings).limit(1);
  return (row ?? defaultSettings()).backupTokenLength ?? 8;
}

/** Wall-clock minute of a Date in Asia/Jakarta (UTC+7, no DST). */
function jakartaMinute(date: Date): number {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return wib.getUTCHours() * 60 + wib.getUTCMinutes();
}

/**
 * Server-side check-in window rules. The client form validates too, but the API
 * must never trust it: a window that ends before it opens, a "late" mark outside
 * the window, or a QR outliving the session would all produce credentials that
 * can never be used consistently.
 */
function assertSessionWindow(input: OpenSessionInput): void {
  if (
    Number.isNaN(input.checkinOpensAt.getTime()) ||
    Number.isNaN(input.checkinClosesAt.getTime()) ||
    Number.isNaN(input.lateAfter.getTime()) ||
    Number.isNaN(input.qrExpiresAt.getTime())
  ) {
    throw Errors.validation("Waktu check-in tidak valid.");
  }
  if (input.checkinClosesAt <= input.checkinOpensAt) {
    throw Errors.validation("Waktu tutup check-in harus setelah waktu buka.");
  }
  if (input.lateAfter < input.checkinOpensAt || input.lateAfter > input.checkinClosesAt) {
    throw Errors.validation(
      "Batas terlambat harus berada di antara waktu buka dan tutup check-in."
    );
  }
  // A meeting window that crosses midnight cannot be represented by the HH:mm
  // pickers, so reject it instead of silently spanning two calendar days.
  if (jakartaMinute(input.checkinClosesAt) <= jakartaMinute(input.checkinOpensAt)) {
    throw Errors.validation("Check-in lintas tengah malam belum didukung.");
  }
}

async function revokeCodes(
  sessionId: string,
  type: "qr" | "backup_token",
  db: DbExecutor = getDb()
): Promise<void> {
  await db
    .update(attendanceCodes)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(attendanceCodes.sessionId, sessionId),
        eq(attendanceCodes.codeType, type),
        isNull(attendanceCodes.revokedAt)
      )
    );
}

async function issueQr(
  sessionId: string,
  meetingId: string,
  expiresAt: Date,
  actorId: string,
  db: DbExecutor = getDb()
): Promise<void> {
  await revokeCodes(sessionId, "qr", db);
  const raw = `FLEXBOX-QR-${meetingId.toUpperCase()}-${randomToken(18)}`;
  await db.insert(attendanceCodes).values({
    sessionId,
    codeType: "qr",
    secretHash: hashSecret(raw),
    secretCiphertext: encryptSecret(raw),
    expiresAt,
    createdBy: actorId,
  });
}

async function issueToken(
  sessionId: string,
  expiresAt: Date,
  actorId: string,
  tokenLength: number,
  db: DbExecutor = getDb()
): Promise<void> {
  await revokeCodes(sessionId, "backup_token", db);
  const raw = randomNumericToken(tokenLength);
  await db.insert(attendanceCodes).values({
    sessionId,
    codeType: "backup_token",
    secretHash: hashSecret(raw),
    secretCiphertext: encryptSecret(raw),
    expiresAt,
    createdBy: actorId,
  });
}

export async function getSessionDto(meetingId: string): Promise<AttendanceSession> {
  const db = getDb();
  const [session] = await db
    .select()
    .from(attendanceSessions)
    .where(eq(attendanceSessions.meetingId, meetingId))
    .limit(1);
  if (!session) throw Errors.notFound("Sesi absensi tidak ditemukan.");
  const codes = await db
    .select()
    .from(attendanceCodes)
    .where(eq(attendanceCodes.sessionId, session.id));
  return buildSessions([session], codes, { includeSecrets: true })[0]!;
}

export interface OpenSessionInput {
  meetingId: string;
  checkinOpensAt: Date;
  checkinClosesAt: Date;
  lateAfter: Date;
  qrExpiresAt: Date;
}

export async function openSession(
  actor: Actor,
  input: OpenSessionInput
): Promise<AttendanceSession> {
  const db = getDb();
  const [meeting] = await db
    .select()
    .from(meetings)
    .where(eq(meetings.id, input.meetingId))
    .limit(1);
  if (!meeting) throw Errors.notFound("Pertemuan tidak ditemukan.");

  assertSessionWindow(input);

  const now = new Date();

  // Opening attendance is only valid for a meeting that is still scheduled (or
  // already ongoing). Cancelled/completed meetings must not be revived by a
  // session open.
  if (meeting.status !== "scheduled" && meeting.status !== "ongoing") {
    throw Errors.conflict(
      "MEETING_NOT_OPENABLE",
      "Pertemuan ini tidak dapat dibuka sesi absensinya."
    );
  }

  const tokenLength = await getTokenLength();

  const sessionId = await db.transaction(async (tx) => {
    await tx
      .update(meetings)
      .set({
        status: "ongoing",
        checkinOpensAt: input.checkinOpensAt,
        checkinClosesAt: input.checkinClosesAt,
        lateAfter: input.lateAfter,
        updatedAt: now,
      })
      .where(eq(meetings.id, input.meetingId));

    const [existing] = await tx
      .select()
      .from(attendanceSessions)
      .where(eq(attendanceSessions.meetingId, input.meetingId))
      .limit(1);

    let id: string;
    if (existing) {
      id = existing.id;
      await tx
        .update(attendanceSessions)
        .set({
          status: "open",
          openedAt: now,
          closedAt: null,
          openedBy: actor.userId,
          closedBy: null,
          checkinOpensAt: input.checkinOpensAt,
          checkinClosesAt: input.checkinClosesAt,
          lateAfter: input.lateAfter,
          backupTokenVisible: false,
        })
        .where(eq(attendanceSessions.id, id));
    } else {
      const [created] = await tx
        .insert(attendanceSessions)
        .values({
          meetingId: input.meetingId,
          status: "open",
          openedAt: now,
          openedBy: actor.userId,
          checkinOpensAt: input.checkinOpensAt,
          checkinClosesAt: input.checkinClosesAt,
          lateAfter: input.lateAfter,
          backupTokenVisible: false,
        })
        .returning({ id: attendanceSessions.id });
      id = created.id;
    }

    // QR + backup token must be issued atomically: never leave a session with a
    // freshly rotated QR but a stale token (or vice-versa).
    await issueQr(id, input.meetingId, input.qrExpiresAt, actor.userId, tx);
    await issueToken(id, input.checkinClosesAt, actor.userId, tokenLength, tx);

    return id;
  });

  await logAudit({
    actorId: actor.userId,
    action: "session.opened",
    entityType: "session",
    entityId: sessionId,
    meetingId: input.meetingId,
    reason: "Sesi absensi dibuka.",
  });

  return getSessionDto(input.meetingId);
}

export async function closeSession(
  actor: Actor,
  meetingId: string
): Promise<AttendanceSession> {
  const db = getDb();
  const [session] = await db
    .select()
    .from(attendanceSessions)
    .where(eq(attendanceSessions.meetingId, meetingId))
    .limit(1);
  if (!session) throw Errors.notFound("Sesi absensi tidak ditemukan.");
  if (session.status !== "open") {
    throw Errors.conflict("SESSION_CLOSED", "Sesi absensi belum dibuka atau sudah ditutup.");
  }

  const now = new Date();

  // Close + finalize inside ONE transaction. Finalization (participant records)
  // must commit with the session close, otherwise a failure mid-way leaves a
  // completed meeting with missing attendance rows.
  const affected = await db.transaction(async (tx) => {
    await tx
      .update(attendanceSessions)
      .set({
        status: "closed",
        closedAt: now,
        closedBy: actor.userId,
        backupTokenVisible: false,
      })
      .where(eq(attendanceSessions.id, session.id));

    await tx
      .update(attendanceCodes)
      .set({ revokedAt: now })
      .where(
        and(eq(attendanceCodes.sessionId, session.id), isNull(attendanceCodes.revokedAt))
      );

    await tx
      .update(meetings)
      .set({ status: "completed", updatedAt: now })
      .where(eq(meetings.id, meetingId));

    // Finalize missing participants: approved leave -> excused,
    // pending -> pending_review, else absent.
    const participants = await tx
      .select()
      .from(meetingParticipants)
      .where(eq(meetingParticipants.meetingId, meetingId));
    const existingRecords = await tx
      .select()
      .from(attendanceRecords)
      .where(eq(attendanceRecords.meetingId, meetingId));
    const recordedUsers = new Set(existingRecords.map((r) => r.userId));

    const leaves = await tx
      .select()
      .from(leaveRequests)
      .where(eq(leaveRequests.meetingId, meetingId));
    const leaveByUser = new Map(leaves.map((l) => [l.userId, l]));

    const missing = participants.filter((p) => !recordedUsers.has(p.userId));
    if (missing.length > 0) {
      await tx
        .insert(attendanceRecords)
        .values(
          missing.map((p) => {
            const leave = leaveByUser.get(p.userId);
            const status: "excused" | "pending_review" | "absent" =
              leave?.status === "approved"
                ? "excused"
                : leave?.status === "pending"
                  ? "pending_review"
                  : "absent";
            return {
              meetingId,
              userId: p.userId,
              status,
              recordedBy: actor.userId,
              adminNote: "Penetapan otomatis saat sesi ditutup",
            };
          })
        )
        .onConflictDoNothing();
    }

    return missing.map((p) => p.userId);
  });

  await logAudit({
    actorId: actor.userId,
    action: "session.closed",
    entityType: "session",
    entityId: session.id,
    meetingId,
    reason: "Sesi absensi ditutup dan kehadiran difinalisasi.",
  });

  for (const userId of affected) {
    await recomputeStreak(userId);
  }

  return getSessionDto(meetingId);
}

export async function regenerateQr(
  actor: Actor,
  meetingId: string
): Promise<AttendanceSession> {
  const dto = await getSessionDto(meetingId);
  if (dto.status !== "open") throw Errors.conflict("SESSION_CLOSED", "Sesi belum dibuka.");

  const db = getDb();
  const [session] = await db
    .select()
    .from(attendanceSessions)
    .where(eq(attendanceSessions.meetingId, meetingId))
    .limit(1);
  if (!session) throw Errors.notFound("Sesi absensi tidak ditemukan.");

  const tokenLength = await getTokenLength();

  // Rotate QR *and* backup token in one transaction. Rotating only the QR would
  // leave the previous backup token valid — a credential that should have been
  // rotated with the QR it belongs to.
  await db.transaction(async (tx) => {
    await issueQr(session.id, meetingId, session.checkinClosesAt, actor.userId, tx);
    await issueToken(
      session.id,
      session.checkinClosesAt,
      actor.userId,
      tokenLength,
      tx
    );
    await tx
      .update(attendanceSessions)
      .set({ backupTokenVisible: false })
      .where(eq(attendanceSessions.id, session.id));
  });

  await logAudit({
    actorId: actor.userId,
    action: "qr.regenerated",
    entityType: "session",
    entityId: session.id,
    meetingId,
    reason: "Kode QR dan token cadangan diperbarui.",
  });
  return getSessionDto(meetingId);
}

export async function generateToken(
  actor: Actor,
  meetingId: string
): Promise<AttendanceSession> {
  const dto = await getSessionDto(meetingId);
  if (dto.status !== "open") throw Errors.conflict("SESSION_CLOSED", "Sesi belum dibuka.");

  const db = getDb();
  const [session] = await db
    .select()
    .from(attendanceSessions)
    .where(eq(attendanceSessions.meetingId, meetingId))
    .limit(1);
  if (!session) throw Errors.notFound("Sesi absensi tidak ditemukan.");

  const tokenLength = await getTokenLength();
  await db.transaction(async (tx) => {
    await issueToken(session.id, session.checkinClosesAt, actor.userId, tokenLength, tx);
    await tx
      .update(attendanceSessions)
      .set({ backupTokenVisible: true })
      .where(eq(attendanceSessions.id, session.id));
  });

  await logAudit({
    actorId: actor.userId,
    action: "token.generated",
    entityType: "session",
    entityId: session.id,
    meetingId,
    reason: "Token cadangan dibuat.",
  });
  return getSessionDto(meetingId);
}

export async function toggleTokenVisibility(
  actor: Actor,
  meetingId: string
): Promise<AttendanceSession> {
  const db = getDb();
  const [session] = await db
    .select()
    .from(attendanceSessions)
    .where(eq(attendanceSessions.meetingId, meetingId))
    .limit(1);
  if (!session) throw Errors.notFound("Sesi tidak ditemukan.");

  await db
    .update(attendanceSessions)
    .set({ backupTokenVisible: !session.backupTokenVisible })
    .where(eq(attendanceSessions.id, session.id));

  return getSessionDto(meetingId);
}
