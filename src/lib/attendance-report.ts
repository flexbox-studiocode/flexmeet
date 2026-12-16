import type { AccountStatus, AttendanceStatus, CheckinMethod } from "./types";

/**
 * Global attendance report ("Rekap Kehadiran") — single source of truth.
 *
 * This module is intentionally server-agnostic: the server route, the Excel
 * export and the `/admin/records` page all feed it the same DTO shapes so a
 * filter can never mean one thing in the table and another in the export.
 *
 * Report policy (see docs/ATTENDANCE_REPORT.md):
 *  - A *qualifying meeting* is completed, not cancelled, past its start time,
 *    marked required (`isRequired !== false`) and inside the WIB date range.
 *    Scheduled/ongoing (not-yet-finalized) and cancelled meetings never enter
 *    the denominator.
 *  - A member owes attendance for every qualifying meeting they participate
 *    in; that count is the "wajib" column.
 *  - Attendance rate = (present + late) / (present + late + absent). `excused`
 *    (approved leave) and `pending_review` (undecided) are excluded: neither is
 *    treated as an absence, and the denominator is never zero.
 *  - A participant with no attendance record (unfinalized) is never counted as
 *    `pending_review`. That bug inflated "Tinjauan" and is the defect this
 *    module centralises a fix for.
 */

export interface AttendanceReportMemberInput {
  id: string;
  name: string;
  memberCode: string | null;
  accountStatus: AccountStatus;
  role: string | null;
}

export interface AttendanceReportMeetingInput {
  id: string;
  title: string;
  startsAt: string;
  status: string;
  isRequired?: boolean;
  participantIds: string[];
}

export interface AttendanceReportRecordInput {
  meetingId: string;
  userId: string;
  status: AttendanceStatus;
  checkedInAt: string | null;
  checkinMethod: CheckinMethod | null;
  adminNote: string | null;
}

export interface AttendanceReportInput {
  members: AttendanceReportMemberInput[];
  meetings: AttendanceReportMeetingInput[];
  records: AttendanceReportRecordInput[];
}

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
  checkinMethod: CheckinMethod | null;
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
export function wibDate(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function buildAttendanceReport(
  input: AttendanceReportInput,
  filters: AttendanceReportFilters,
  now: Date = new Date()
): AttendanceReport {
  const q = filters.q?.trim().toLowerCase();
  const statusFilter =
    filters.status && filters.status !== "all" ? filters.status : null;
  const accountFilter =
    filters.accountStatus && filters.accountStatus !== "all"
      ? filters.accountStatus
      : null;

  const qualifying = input.meetings.filter((meeting) => {
    if (meeting.status !== "completed") return false;
    if (meeting.isRequired === false) return false;
    if (new Date(meeting.startsAt).getTime() > now.getTime()) return false;
    if (filters.meetingId && meeting.id !== filters.meetingId) return false;
    const date = wibDate(meeting.startsAt);
    if (filters.start && date < filters.start) return false;
    if (filters.end && date > filters.end) return false;
    return true;
  });
  const qualifyingIds = new Set(qualifying.map((meeting) => meeting.id));

  const members = input.members
    .filter((row) => row.role !== "admin")
    .filter(
      (row) => !accountFilter || (row.accountStatus ?? "active") === accountFilter
    )
    .filter((row) => !filters.memberId || row.id === filters.memberId)
    .filter(
      (row) =>
        !q || `${row.name} ${row.memberCode ?? ""}`.toLowerCase().includes(q)
    )
    .map((row) => ({
      userId: row.id,
      name: row.name,
      memberCode: row.memberCode ?? null,
      accountStatus: (row.accountStatus ?? "active") as AccountStatus,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const memberIds = new Set(members.map((member) => member.userId));

  const participantsByMeeting = new Map<string, string[]>();
  for (const meeting of input.meetings) {
    participantsByMeeting.set(meeting.id, meeting.participantIds);
  }

  const recordByKey = new Map<string, AttendanceReportRecordInput>();
  for (const record of input.records) {
    if (!qualifyingIds.has(record.meetingId)) continue;
    recordByKey.set(`${record.meetingId}:${record.userId}`, record);
  }

  const memberById = new Map(members.map((member) => [member.userId, member]));

  // One flat row per (member, qualifying meeting) that survives the filters.
  interface ScopedRow {
    meeting: AttendanceReportMeetingInput;
    member: (typeof members)[number];
    record: AttendanceReportRecordInput | null;
    status: AttendanceStatus | null;
  }
  const rows: ScopedRow[] = [];
  for (const meeting of qualifying) {
    const ids = participantsByMeeting.get(meeting.id) ?? [];
    for (const userId of ids) {
      const member = memberById.get(userId);
      if (!member || !memberIds.has(userId)) continue;
      const record = recordByKey.get(`${meeting.id}:${userId}`) ?? null;
      const status = record?.status ?? null;
      if (statusFilter && status !== statusFilter) continue;
      rows.push({ meeting, member, record, status });
    }
  }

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
  for (const row of rows) {
    if (row.status === "present") summary.present += 1;
    else if (row.status === "late") summary.late += 1;
    else if (row.status === "excused") summary.excused += 1;
    else if (row.status === "absent") summary.absent += 1;
    else if (row.status === "pending_review") summary.pendingReview += 1;
  }
  summary.attendanceRate = rate(
    summary.present + summary.late,
    summary.present + summary.late + summary.absent
  );

  // Per-member recap. "Wajib" counts every qualifying meeting the member
  // participates in, independent of the attendance-status filter.
  const requiredByMember = new Map<string, number>();
  for (const meeting of qualifying) {
    for (const userId of participantsByMeeting.get(meeting.id) ?? []) {
      if (memberIds.has(userId)) {
        requiredByMember.set(userId, (requiredByMember.get(userId) ?? 0) + 1);
      }
    }
  }

  const memberRowsByUser = new Map<string, ScopedRow[]>();
  for (const row of rows) {
    const list = memberRowsByUser.get(row.member.userId) ?? [];
    list.push(row);
    memberRowsByUser.set(row.member.userId, list);
  }

  const memberRecap: MemberRecapRow[] = members
    .map((member) => {
      const scoped = memberRowsByUser.get(member.userId) ?? [];
      let p = 0;
      let l = 0;
      let e = 0;
      let a = 0;
      let pending = 0;
      for (const row of scoped) {
        if (row.status === "present") p += 1;
        else if (row.status === "late") l += 1;
        else if (row.status === "excused") e += 1;
        else if (row.status === "absent") a += 1;
        else if (row.status === "pending_review") pending += 1;
      }
      const required = requiredByMember.get(member.userId) ?? 0;
      return {
        ...member,
        requiredMeetings: required,
        present: p,
        late: l,
        excused: e,
        absent: a,
        pendingReview: pending,
        // Missing/unfinalized records only; never a fabricated status.
        openMeetings: Math.max(0, required - (p + l + e + a + pending)),
        attendanceRate: rate(p + l, p + l + a),
      };
    })
    // When filtering by status, hide members with no matching rows.
    .filter((row) => !statusFilter || row.present + row.late + row.excused + row.absent + row.pendingReview > 0);

  const attendance: MeetingDetailRow[] = [];
  const meetingStats: MeetingStatsRow[] = [];
  const statsByMeeting = new Map<string, MeetingStatsRow>();
  for (const meeting of qualifying) {
    const scoped = rows.filter((row) => row.meeting.id === meeting.id);
    const stats: MeetingStatsRow = {
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      meetingStartsAt: meeting.startsAt,
      participants: scoped.length,
      present: 0,
      late: 0,
      excused: 0,
      absent: 0,
      pendingReview: 0,
      attendanceRate: 0,
    };
    for (const row of scoped) {
      if (row.status === "present") stats.present += 1;
      else if (row.status === "late") stats.late += 1;
      else if (row.status === "excused") stats.excused += 1;
      else if (row.status === "absent") stats.absent += 1;
      else if (row.status === "pending_review") stats.pendingReview += 1;
      attendance.push({
        meetingId: meeting.id,
        meetingTitle: meeting.title,
        meetingStartsAt: meeting.startsAt,
        userId: row.member.userId,
        userName: row.member.name,
        memberCode: row.member.memberCode,
        checkedInAt: row.record?.checkedInAt ?? null,
        checkinMethod: row.record?.checkinMethod ?? null,
        status: row.status,
        correctionNote: row.record?.adminNote ?? null,
      });
    }
    stats.attendanceRate = rate(
      stats.present + stats.late,
      stats.present + stats.late + stats.absent
    );
    statsByMeeting.set(meeting.id, stats);
    if (
      !statusFilter ||
      stats.present + stats.late + stats.excused + stats.absent + stats.pendingReview >
        0
    ) {
      meetingStats.push(stats);
    }
  }

  return {
    filters,
    generatedAt: now.toISOString(),
    summary,
    members: memberRecap,
    attendance,
    meetingStats,
  };
}
