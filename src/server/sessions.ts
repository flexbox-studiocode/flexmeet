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

async function getTokenLength(): Promise<number> {
  const db = getDb();
  const [row] = await db.select().from(systemSettings).limit(1);
  return (row ?? defaultSettings()).backupTokenLength ?? 8;
}

async function revokeCodes(sessionId: string, type: "qr" | "backup_token"): Promise<void> {
  await getDb()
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
  actorId: string
): Promise<void> {
  await revokeCodes(sessionId, "qr");
  const raw = `FLEXBOX-QR-${meetingId.toUpperCase()}-${randomToken(18)}`;
  await getDb().insert(attendanceCodes).values({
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
  actorId: string
): Promise<void> {
  await revokeCodes(sessionId, "backup_token");
  const raw = randomNumericToken(await getTokenLength());
  await getDb().insert(attendanceCodes).values({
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

  if (input.checkinClosesAt <= input.checkinOpensAt) {
    throw Errors.validation("Waktu tutup check-in harus setelah waktu buka.");
  }

  const now = new Date();

  await db
    .update(meetings)
    .set({
      status: "ongoing",
      checkinOpensAt: input.checkinOpensAt,
      checkinClosesAt: input.checkinClosesAt,
      lateAfter: input.lateAfter,
      updatedAt: now,
    })
    .where(eq(meetings.id, input.meetingId));

  const [existing] = await db
    .select()
    .from(attendanceSessions)
    .where(eq(attendanceSessions.meetingId, input.meetingId))
    .limit(1);

  let sessionId: string;
  if (existing) {
    sessionId = existing.id;
    await db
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
      .where(eq(attendanceSessions.id, sessionId));
  } else {
    const [created] = await db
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
    sessionId = created.id;
  }

  await issueQr(sessionId, input.meetingId, input.qrExpiresAt, actor.userId);
  await issueToken(sessionId, input.checkinClosesAt, actor.userId);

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

  const now = new Date();

  await db
    .update(attendanceSessions)
    .set({
      status: "closed",
      closedAt: now,
      closedBy: actor.userId,
      backupTokenVisible: false,
    })
    .where(eq(attendanceSessions.id, session.id));

  await db
    .update(attendanceCodes)
    .set({ revokedAt: now })
    .where(
      and(eq(attendanceCodes.sessionId, session.id), isNull(attendanceCodes.revokedAt))
    );

  await db
    .update(meetings)
    .set({ status: "completed", updatedAt: now })
    .where(eq(meetings.id, meetingId));

  // Finalize missing participants: approved leave -> excused, pending -> pending_review, else absent.
  const participants = await db
    .select()
    .from(meetingParticipants)
    .where(eq(meetingParticipants.meetingId, meetingId));
  const existingRecords = await db
    .select()
    .from(attendanceRecords)
    .where(eq(attendanceRecords.meetingId, meetingId));
  const recordedUsers = new Set(existingRecords.map((r) => r.userId));

  const leaves = await db
    .select()
    .from(leaveRequests)
    .where(eq(leaveRequests.meetingId, meetingId));
  const leaveByUser = new Map(leaves.map((l) => [l.userId, l]));

  const affected = new Set<string>();
  for (const p of participants) {
    if (recordedUsers.has(p.userId)) continue;
    const leave = leaveByUser.get(p.userId);
    const status =
      leave?.status === "approved"
        ? "excused"
        : leave?.status === "pending"
          ? "pending_review"
          : "absent";
    await db.insert(attendanceRecords).values({
      meetingId,
      userId: p.userId,
      status,
      recordedBy: actor.userId,
      adminNote: "Penetapan otomatis saat sesi ditutup",
    });
    affected.add(p.userId);
  }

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

  await issueQr(session.id, meetingId, session.checkinClosesAt, actor.userId);
  await logAudit({
    actorId: actor.userId,
    action: "qr.regenerated",
    entityType: "session",
    entityId: session.id,
    meetingId,
    reason: "Kode QR diperbarui.",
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

  await issueToken(session.id, session.checkinClosesAt, actor.userId);
  await db
    .update(attendanceSessions)
    .set({ backupTokenVisible: true })
    .where(eq(attendanceSessions.id, session.id));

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
