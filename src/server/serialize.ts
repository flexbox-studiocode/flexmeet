import "server-only";
import { getInitials } from "@/lib/format";
import type {
  AttendanceRecord,
  AttendanceSession,
  AuditLog,
  LeaveRequest,
  Meeting,
  MeetingSeries,
  RecurrenceRule,
  SystemSettings,
  UserAccount,
} from "@/lib/types";
import {
  attendanceCodes,
  attendanceRecords,
  attendanceSessions,
  auditLogs,
  leaveRequests,
  meetingParticipants,
  meetingSeries,
  meetings,
  memberProfiles,
  systemSettings,
  user,
} from "@/lib/db/schema";
import { decryptSecret } from "./crypto";
import { DEFAULT_TIMEZONE } from "./time";

export type UserRow = typeof user.$inferSelect;
export type ProfileRow = typeof memberProfiles.$inferSelect;
export type SeriesRow = typeof meetingSeries.$inferSelect;
export type MeetingRow = typeof meetings.$inferSelect;
export type ParticipantRow = typeof meetingParticipants.$inferSelect;
export type SessionRow = typeof attendanceSessions.$inferSelect;
export type CodeRow = typeof attendanceCodes.$inferSelect;
export type RecordRow = typeof attendanceRecords.$inferSelect;
export type LeaveRow = typeof leaveRequests.$inferSelect;
export type AuditRow = typeof auditLogs.$inferSelect;
export type SettingsRow = typeof systemSettings.$inferSelect;

type UserWithProfile = { u: UserRow; p: ProfileRow | null };

function iso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

export function defaultSettings(): SystemSettings {
  return {
    timezone: DEFAULT_TIMEZONE,
    checkinLeadMinutes: 5,
    checkinCloseMinutes: 20,
    lateAfterMinutes: 10,
    backupTokenLength: 8,
  };
}

export function buildUserAccounts(rows: UserWithProfile[]): UserAccount[] {
  return rows.map(({ u, p }) => {
    const role = u.role === "admin" ? "admin" : "member";
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role,
      memberCode: p?.memberCode ?? null,
      accountStatus: role === "admin" ? "active" : (p?.accountStatus ?? "active"),
      initials: getInitials(u.name),
      avatarUrl: p?.avatarPath ? `/api/members/${u.id}/avatar` : null,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
      archivedAt: iso(p?.archivedAt ?? null),
    };
  });
}

export function buildSeries(rows: SeriesRow[]): MeetingSeries[] {
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description ?? "",
    timezone: r.timezone,
    recurrenceRule: r.recurrenceRule as unknown as RecurrenceRule,
    defaultStartTime: r.defaultStartTime,
    durationMinutes: r.durationMinutes,
    defaultCheckinLeadMinutes: r.defaultCheckinLeadMinutes,
    defaultCheckinCloseMinutes: r.defaultCheckinCloseMinutes,
    defaultLateAfterMinutes: r.defaultLateAfterMinutes,
    countsForStreak: r.countsForStreak,
    status: r.status,
    createdBy: r.createdBy,
    createdAt: r.createdAt.toISOString(),
  }));
}

function recurrenceLabelFor(
  seriesId: string | null,
  seriesById: Map<string, SeriesRow>
): Meeting["recurrenceLabel"] {
  if (!seriesId) return "Sekali";
  const series = seriesById.get(seriesId);
  const freq = (series?.recurrenceRule as RecurrenceRule | undefined)?.frequency;
  return freq === "monthly" ? "Bulanan" : "Mingguan";
}

export function buildMeetings(
  rows: MeetingRow[],
  participants: ParticipantRow[],
  seriesRows: SeriesRow[]
): Meeting[] {
  const seriesById = new Map(seriesRows.map((s) => [s.id, s]));
  const partsByMeeting = new Map<string, string[]>();
  for (const p of participants) {
    const list = partsByMeeting.get(p.meetingId) ?? [];
    list.push(p.userId);
    partsByMeeting.set(p.meetingId, list);
  }
  return rows.map((r) => ({
    id: r.id,
    seriesId: r.seriesId,
    recurrenceLabel: recurrenceLabelFor(r.seriesId, seriesById),
    title: r.title,
    description: r.description ?? "",
    location: r.location ?? "",
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    checkinOpensAt: r.checkinOpensAt.toISOString(),
    checkinClosesAt: r.checkinClosesAt.toISOString(),
    lateAfter: r.lateAfter.toISOString(),
    countsForStreak: r.countsForStreak,
    isRequired: r.isRequired,
    status: r.status,
    participantIds: partsByMeeting.get(r.id) ?? [],
    createdBy: r.createdBy,
    createdAt: r.createdAt.toISOString(),
  }));
}

function latestCode(codes: CodeRow[], type: "qr" | "backup_token"): CodeRow | null {
  let best: CodeRow | null = null;
  for (const code of codes) {
    if (code.codeType !== type || code.revokedAt) continue;
    if (!best || code.createdAt > best.createdAt) best = code;
  }
  return best;
}

function reveal(secretCiphertext: string, includeSecrets: boolean): string | null {
  if (!includeSecrets) return null;
  try {
    return decryptSecret(secretCiphertext);
  } catch {
    return null;
  }
}

export function buildSessions(
  rows: SessionRow[],
  codes: CodeRow[],
  opts: { includeSecrets: boolean; now?: Date }
): AttendanceSession[] {
  const nowMs = (opts.now ?? new Date()).getTime();
  const codesBySession = new Map<string, CodeRow[]>();
  for (const code of codes) {
    const list = codesBySession.get(code.sessionId) ?? [];
    list.push(code);
    codesBySession.set(code.sessionId, list);
  }
  return rows.map((r) => {
    const sessionCodes = r.status === "open" ? codesBySession.get(r.id) ?? [] : [];
    const qr = latestCode(sessionCodes, "qr");
    const token = latestCode(sessionCodes, "backup_token");
    return {
      id: r.id,
      meetingId: r.meetingId,
      status: r.status,
      openedAt: iso(r.openedAt),
      closedAt: iso(r.closedAt),
      openedBy: r.openedBy,
      closedBy: r.closedBy,
      qrCodeValue: qr && qr.expiresAt.getTime() > nowMs ? reveal(qr.secretCiphertext, opts.includeSecrets) : null,
      qrExpiresAt: qr ? iso(qr.expiresAt) : null,
      backupToken: token && token.expiresAt.getTime() > nowMs ? reveal(token.secretCiphertext, opts.includeSecrets) : null,
      backupTokenVisible: r.backupTokenVisible,
      backupTokenExpiresAt: token ? iso(token.expiresAt) : null,
      checkinOpensAt: r.checkinOpensAt.toISOString(),
      checkinClosesAt: r.checkinClosesAt.toISOString(),
      lateAfter: r.lateAfter.toISOString(),
    };
  });
}

export function buildRecords(rows: RecordRow[]): AttendanceRecord[] {
  return rows.map((r) => ({
    id: r.id,
    meetingId: r.meetingId,
    userId: r.userId,
    status: r.status,
    checkinMethod: r.checkinMethod,
    checkedInAt: iso(r.checkedInAt),
    recordedBy: r.recordedBy,
    adminNote: r.adminNote,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export interface LeaveAttendanceContext {
  records: RecordRow[];
  meetings: MeetingRow[];
}

export function buildLeaves(
  rows: LeaveRow[],
  names: Map<string, string>,
  attendance?: LeaveAttendanceContext
): LeaveRequest[] {
  const meetingById = new Map(
    (attendance?.meetings ?? []).map((m) => [m.id, m])
  );

  const relatedFor = (r: LeaveRow) => {
    if (!attendance) return [];
    const records = attendance.records.filter((record) => {
      if (record.userId !== r.userId) return false;
      if (r.requestType === "period") {
        if (!r.startDate || !r.endDate) return false;
        const from = new Date(`${r.startDate}T00:00:00+07:00`).getTime();
        const to = new Date(`${r.endDate}T23:59:59.999+07:00`).getTime();
        const meeting = meetingById.get(record.meetingId);
        if (!meeting) return false;
        const at = meeting.startsAt.getTime();
        return at >= from && at <= to;
      }
      return record.meetingId === r.meetingId;
    });
    return records
      .map((record) => {
        const meeting = meetingById.get(record.meetingId);
        if (!meeting) return null;
        return {
          meetingId: record.meetingId,
          meetingTitle: meeting.title,
          startsAt: meeting.startsAt.toISOString(),
          status: record.status,
          checkedInAt: iso(record.checkedInAt),
          checkinMethod: record.checkinMethod,
          adminNote: record.adminNote,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  };

  return rows.map((r) => ({
    id: r.id,
    requestType: r.requestType,
    meetingId: r.meetingId,
    startDate: r.startDate,
    endDate: r.endDate,
    userId: r.userId,
    reason: r.reason,
    description: r.description,
    evidenceName: r.evidenceName,
    evidencePreviewUrl: r.evidencePath ? `/api/evidence/${r.id}` : null,
    status: r.status,
    submittedAfterCheckin: r.submittedAfterCheckin,
    attendanceAction: r.attendanceAction,
    previousAttendanceStatus: r.previousAttendanceStatus,
    newAttendanceStatus: r.newAttendanceStatus,
    relatedAttendance: relatedFor(r),
    reviewedBy: r.reviewedBy,
    reviewedByName: r.reviewedBy ? names.get(r.reviewedBy) ?? null : null,
    reviewedAt: iso(r.reviewedAt),
    reviewNote: r.reviewNote,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export function buildAudit(rows: AuditRow[], names: Map<string, string>): AuditLog[] {
  return rows.map((r) => ({
    id: r.id,
    actorId: r.actorId ?? "",
    actorName: (r.actorId && names.get(r.actorId)) || "Sistem",
    action: r.action as AuditLog["action"],
    entityType: r.entityType as AuditLog["entityType"],
    entityId: r.entityId ?? "",
    meetingId: r.meetingId ?? undefined,
    targetUserName: r.targetUserName ?? undefined,
    previousStatus: r.previousStatus ?? undefined,
    newStatus: r.newStatus ?? undefined,
    methodLabel: r.methodLabel ?? undefined,
    reason: r.reason ?? "",
    createdAt: r.createdAt.toISOString(),
  }));
}

export function buildSettings(row: SettingsRow | null): SystemSettings {
  if (!row) return defaultSettings();
  return {
    timezone: row.timezone,
    checkinLeadMinutes: row.checkinLeadMinutes,
    checkinCloseMinutes: row.checkinCloseMinutes,
    lateAfterMinutes: row.lateAfterMinutes,
    backupTokenLength: row.backupTokenLength,
  };
}
