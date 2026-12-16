import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  meetingParticipants,
  meetings,
  memberProfiles,
  user,
} from "@/lib/db/schema";
import type { AccountStatus, AttendanceStatus } from "@/lib/types";

/**
 * Global attendance report ("Rekap Kehadiran").
 *
 * Report policy (documented in docs/ATTENDANCE_REPORT.md):
 *  - A *qualifying meeting* is completed, not cancelled, past its start time and
 *    marked required (`is_required`). Scheduled/ongoing (not-yet-finalized) and
 *    cancelled meetings never enter the denominator.
 *  - A member owes attendance for every qualifying meeting they are a
 *    participant of; that count is the "wajib" column.
 *  - Attendance rate = (present + late) / (present + late + absent). `excused`
 *    (approved leave) and `pending_review` (undecided) are excluded from the
 *    denominator: neither is treated as an absence.
 */

export interface AttendanceReportFilters {
  /** Inclusive WIB calendar dates, `YYYY-MM-DD`. */
  start?: string;
  end?: string;
  memberId?: string;
  meetingId?: string;
  status?: AttendanceStatus | "all";
  accountStatus?: AccountStatus | "all";
  /** Free-text search over member name/code and meeting title. */
  q?: string;
}

export interface AttendanceReportSummary {
  totalMembers: number;
  qualifyingMeetings: number;
  present: number;
  late: number;
  excused: number;
  absent: number;
  pendingReview: number;
  attendanceRate: number;
}

export interface MemberRecapRow {
  userId: string;
  name: string;
  memberCode: string | null;
  accountStatus: AccountStatus;
  requiredMeetings: number;
  present: number;
  late: number;
  excused: number;
  absent: number;
  pendingReview: number;
  openMeetings: number;
  attendanceRate: number;
}

export interface MeetingDetailRow {
  meetingId: string;
  meetingTitle: string;
  meetingStartsAt: string;
  userId: string;
  userName: string;
  memberCode: string | null;
  checkedInAt: string | null;
  checkinMethod: string | null;
  /** null means the record has not been finalized yet. */
  status: AttendanceStatus | null;
  correctionNote: string | null;
}

export interface MeetingStatsRow {
  meetingId: string;
  meetingTitle: string;
  meetingStartsAt: string;
  participants: number;
  present: number;
  late: number;
  excused: number;
  absent: number;
  pendingReview: number;
  attendanceRate: number;
}

export interface AttendanceReport {
  filters: AttendanceReportFilters;
  generatedAt: string;
  summary: AttendanceReportSummary;
  members: MemberRecapRow[];
  attendance: MeetingDetailRow[];
  meetingStats: MeetingStatsRow[];
}

function rate(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 10000) / 100;
}

/** WIB calendar date (`YYYY-MM-DD`) of an instant. */
function wibDate(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export async function buildAttendanceReport(
  filters: AttendanceReportFilters,
  now: Date = new Date()
): Promise<AttendanceReport> {
  const db = getDb();

  const [userRows, participantRows, meetingRows, recordRows] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        role: user.role,
        memberCode: memberProfiles.memberCode,
        accountStatus: memberProfiles.accountStatus,
      })
      .from(user)
      .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id)),
    db
      .select({
        meetingId: meetingParticipants.meetingId,
        userId: meetingParticipants.userId,
      })
      .from(meetingParticipants),
    db.select().from(meetings),
    db.select().from(attendanceRecords),
  ]);

  const q = filters.q?.trim().toLowerCase();

  const qualifying = meetingRows.filter((meeting) => {
    if (meeting.status !== "completed") return false;
    if (meeting.isRequired === false) return false;
    if (new Date(meeting.startsAt).getTime() > now.getTime()) return false;
    if (filters.meetingId && meeting.id !== filters.meetingId) return false;
    const date = wibDate(meeting.startsAt.toISOString());
    if (filters.start && date < filters.start) return false;
    if (filters.end && date > filters.end) return false;
    return true;
  });
  const qualifyingIds = new Set(qualifying.map((meeting) => meeting.id));

  const accountFilter =
    filters.accountStatus && filters.accountStatus !== "all"
      ? filters.accountStatus
      : null;

  const members = userRows
    .filter((row) => row.role !== "admin")
    .filter((row) => !accountFilter || (row.accountStatus ?? "active") === accountFilter)
    .filter((row) => !filters.memberId || row.id === filters.memberId)
    .filter(
      (row) =>
        !q ||
        `${row.name} ${row.memberCode ?? ""}`.toLowerCase().includes(q)
    )
    .map((row) => ({
      userId: row.id,
      name: row.name,
      memberCode: row.memberCode ?? null,
      accountStatus: (row.accountStatus ?? "active") as AccountStatus,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const memberIds = new Set(members.map((member) => member.userId));

  const participantsByMeeting = new Map<string, Set<string>>();
  for (const row of participantRows) {
    if (!participantsByMeeting.has(row.meetingId)) {
      participantsByMeeting.set(row.meetingId, new Set());
    }
    participantsByMeeting.get(row.meetingId)!.add(row.userId);
  }

  const recordByKey = new Map<string, (typeof recordRows)[number]>();
  for (const record of recordRows) {
    if (!qualifyingIds.has(record.meetingId)) continue;
    recordByKey.set(`${record.meetingId}:${record.userId}`, record);
  }

  const memberById = new Map(members.map((member) => [member.userId, member]));
  const summary: AttendanceReportSummary = {
    totalMembers: members.length,
    qualifyingMeetings: qualifying.length,
    present: 0,
    late: 0,
    excused: 0,
    absent: 0,
    pendingReview: 0,
    attendanceRate: 0,
  };

  const memberRecap: MemberRecapRow[] = [];
  const attendance: MeetingDetailRow[] = [];
  const meetingStats: MeetingStatsRow[] = [];

  // Per-meeting aggregation first.
  for (const meeting of qualifying) {
    const participantIds = [...(participantsByMeeting.get(meeting.id) ?? [])].filter(
      (id) => memberIds.has(id)
    );
    let p = 0;
    let l = 0;
    let e = 0;
    let a = 0;
    let pending = 0;
    for (const userId of participantIds) {
      const record = recordByKey.get(`${meeting.id}:${userId}`);
      const status = record?.status ?? null;
      const member = memberById.get(userId);
      if (status === "present") p += 1;
      else if (status === "late") l += 1;
      else if (status === "excused") e += 1;
      else if (status === "absent") a += 1;
      else if (status === "pending_review") pending += 1;

      summary.present += status === "present" ? 1 : 0;
      summary.late += status === "late" ? 1 : 0;
      summary.excused += status === "excused" ? 1 : 0;
      summary.absent += status === "absent" ? 1 : 0;
      summary.pendingReview += status === "pending_review" ? 1 : 0;

      attendance.push({
        meetingId: meeting.id,
        meetingTitle: meeting.title,
        meetingStartsAt: meeting.startsAt.toISOString(),
        userId,
        userName: member?.name ?? userId,
        memberCode: member?.memberCode ?? null,
        checkedInAt: record?.checkedInAt ? record.checkedInAt.toISOString() : null,
        checkinMethod: record?.checkinMethod ?? null,
        status,
        correctionNote: record?.adminNote ?? null,
      });
    }
    meetingStats.push({
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      meetingStartsAt: meeting.startsAt.toISOString(),
      participants: participantIds.length,
      present: p,
      late: l,
      excused: e,
      absent: a,
      pendingReview: pending,
      attendanceRate: rate(p + l, p + l + a),
    });
  }

  // Per-member recap.
  for (const member of members) {
    let required = 0;
    let p = 0;
    let l = 0;
    let e = 0;
    let a = 0;
    let pending = 0;
    for (const meeting of qualifying) {
      const ids = participantsByMeeting.get(meeting.id);
      if (!ids?.has(member.userId)) continue;
      required += 1;
      const record = recordByKey.get(`${meeting.id}:${member.userId}`);
      const status = record?.status ?? null;
      if (status === "present") p += 1;
      else if (status === "late") l += 1;
      else if (status === "excused") e += 1;
      else if (status === "absent") a += 1;
      else pending += 1;
    }
    memberRecap.push({
      ...member,
      requiredMeetings: required,
      present: p,
      late: l,
      excused: e,
      absent: a,
      pendingReview: pending,
      openMeetings: required - (p + l + e + a + pending),
      attendanceRate: rate(p + l, p + l + a),
    });
  }

  summary.attendanceRate = rate(
    summary.present + summary.late,
    summary.present + summary.late + summary.absent
  );

  return {
    filters,
    generatedAt: now.toISOString(),
    summary,
    members: memberRecap,
    attendance,
    meetingStats,
  };
}
