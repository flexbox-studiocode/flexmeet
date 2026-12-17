import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  attendanceCodes,
  attendanceSessions,
  meetings,
  systemSettings,
} from "@/lib/db/schema";
import type { AttendanceSession } from "@/lib/types";
import type { Actor } from "@/server/http";
import { Errors } from "@/server/errors";
import { encryptSecret, hashSecret, randomNumericToken, randomToken } from "@/server/crypto";
import { buildSessions, defaultSettings } from "@/server/serialize";
import { logAudit } from "@/server/audit";
import { closeMeeting } from "@/server/closure";
import { databaseTime, lockMeeting } from "@/server/meeting-lock";
import { jakartaTodayIso } from "@/lib/datetime";
import type { Database } from "@/lib/db";

/** A Drizzle executor: either the root db handle or a transaction handle. */
type DbExecutor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

async function getTokenLength(): Promise<number> {
  const db = getDb();
  const [row] = await db.select().from(systemSettings).limit(1);
  return (row ?? defaultSettings()).backupTokenLength ?? 8;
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
  if (input.qrExpiresAt <= input.checkinOpensAt || input.qrExpiresAt > input.checkinClosesAt) {
    throw Errors.validation("QR harus kedaluwarsa setelah absensi dibuka dan paling lambat saat ditutup.");
  }
  if (jakartaTodayIso(input.checkinOpensAt) !== jakartaTodayIso(input.checkinClosesAt)) {
    throw Errors.validation("Check-in lintas tengah malam belum didukung.");
  }
}

async function revokeCodes(
  sessionId: string,
  type: "qr" | "backup_token",
  db: DbExecutor = getDb(),
  now: Date = new Date()
): Promise<void> {
  await db
    .update(attendanceCodes)
    .set({ revokedAt: now })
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
  db: DbExecutor = getDb(),
  now: Date = new Date()
): Promise<void> {
  await revokeCodes(sessionId, "qr", db, now);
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
  db: DbExecutor = getDb(),
  now: Date = new Date()
): Promise<void> {
  await revokeCodes(sessionId, "backup_token", db, now);
  // The hash is unique across historical as well as active tokens.
  for (let attempt = 0; attempt < 5; attempt++) {
    const raw = randomNumericToken(tokenLength);
    const [created] = await db.insert(attendanceCodes).values({
      sessionId,
      codeType: "backup_token",
      secretHash: hashSecret(raw),
      secretCiphertext: encryptSecret(raw),
      expiresAt,
      createdBy: actorId,
    }).onConflictDoNothing({ target: attendanceCodes.secretHash }).returning({ id: attendanceCodes.id });
    if (created) return;
  }
  throw Errors.conflict("TOKEN_RETRY", "Token belum dapat dibuat. Silakan coba lagi.");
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
    .where(and(eq(attendanceCodes.sessionId, session.id), isNull(attendanceCodes.revokedAt)));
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
  assertSessionWindow(input);
  const tokenLength = await getTokenLength();
  const sessionId = await db.transaction(async (tx) => {
    const meeting = await lockMeeting(tx, input.meetingId);
    if (!meeting) throw Errors.notFound("Pertemuan tidak ditemukan.");
    const [existing] = await tx.select().from(attendanceSessions)
      .where(eq(attendanceSessions.meetingId, input.meetingId));
    const now = await databaseTime(tx);
    if (meeting.status !== "scheduled" || (existing && existing.status !== "not_open") ||
        now >= meeting.endsAt) {
      throw Errors.conflict("MEETING_NOT_OPENABLE", "Sesi sudah dibuka atau pertemuan telah berakhir.");
    }
    if (input.checkinClosesAt > meeting.endsAt ||
        jakartaTodayIso(input.checkinOpensAt) !== jakartaTodayIso(meeting.startsAt)) {
      throw Errors.validation("Check-in harus di tanggal pertemuan dan ditutup paling lambat saat pertemuan berakhir.");
    }
    if (input.qrExpiresAt <= now) {
      throw Errors.validation("Masa berlaku QR sudah berakhir. Periksa jadwal check-in.");
    }

    const window = {
      checkinOpensAt: input.checkinOpensAt,
      checkinClosesAt: input.checkinClosesAt,
      lateAfter: input.lateAfter,
    };
    await tx.update(meetings)
      .set({ ...window, status: "ongoing", updatedAt: now })
      .where(eq(meetings.id, input.meetingId));

    const [session] = await tx.insert(attendanceSessions).values({
      meetingId: input.meetingId,
      ...window, status: "open", openedAt: now, openedBy: actor.userId,
    }).onConflictDoUpdate({
      target: attendanceSessions.meetingId,
      set: {
        ...window, status: "open", openedAt: now, openedBy: actor.userId,
        closedAt: null, closedBy: null, backupTokenVisible: false,
      },
    }).returning({ id: attendanceSessions.id });
    const id = session.id;

    // QR + backup token must be issued atomically: never leave a session with a
    // freshly rotated QR but a stale token (or vice-versa).
    await issueQr(id, input.meetingId, input.qrExpiresAt, actor.userId, tx, now);
    await issueToken(id, input.checkinClosesAt, actor.userId, tokenLength, tx, now);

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
  await closeMeeting(meetingId, actor.userId);
  return getSessionDto(meetingId);
}

async function updateCredentials(
  actor: Actor,
  meetingId: string,
  action: "qr" | "token" | "visibility"
): Promise<AttendanceSession> {
  const tokenLength = await getTokenLength();
  const sessionId = await getDb().transaction(async (tx) => {
    const meeting = await lockMeeting(tx, meetingId);
    const [session] = await tx.select().from(attendanceSessions)
      .where(eq(attendanceSessions.meetingId, meetingId));
    if (!meeting || !session) throw Errors.notFound("Sesi absensi tidak ditemukan.");
    const now = await databaseTime(tx);
    const expiresAt = session.checkinClosesAt < meeting.endsAt ? session.checkinClosesAt : meeting.endsAt;
    if (meeting.status !== "ongoing" || session.status !== "open" || now >= expiresAt) {
      throw Errors.conflict("SESSION_CLOSED", "Sesi belum dibuka atau sudah ditutup.");
    }
    if (action === "qr") await issueQr(session.id, meetingId, expiresAt, actor.userId, tx, now);
    if (action !== "visibility") await issueToken(session.id, expiresAt, actor.userId, tokenLength, tx, now);
    await tx.update(attendanceSessions)
      .set({ backupTokenVisible: action === "visibility" ? !session.backupTokenVisible : action === "token" })
      .where(eq(attendanceSessions.id, session.id));
    return session.id;
  });
  if (action !== "visibility") {
    await logAudit({
      actorId: actor.userId, entityType: "session", entityId: sessionId, meetingId,
      action: action === "qr" ? "qr.regenerated" : "token.generated",
      reason: action === "qr" ? "Kode QR dan token cadangan diperbarui." : "Token cadangan dibuat.",
    });
  }
  return getSessionDto(meetingId);
}

export function regenerateQr(actor: Actor, meetingId: string) {
  return updateCredentials(actor, meetingId, "qr");
}

export function generateToken(actor: Actor, meetingId: string) {
  return updateCredentials(actor, meetingId, "token");
}

export function toggleTokenVisibility(actor: Actor, meetingId: string) {
  return updateCredentials(actor, meetingId, "visibility");
}
