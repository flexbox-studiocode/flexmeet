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
  unfinalized: number;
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

type Counts = Pick<AttendanceReportSummary, "present" | "late" | "excused" | "absent" | "pendingReview">;

export function attendanceRate(counts: Pick<Counts, "present" | "late" | "absent">): number {
  const attended = counts.present + counts.late;
  const denominator = attended + counts.absent;
  return denominator ? Math.round((attended / denominator) * 10000) / 100 : 0;
}

function emptyCounts() {
  return { present: 0, late: 0, excused: 0, absent: 0, pendingReview: 0, attendanceRate: 0 };
}

export function countStatus(counts: Counts, status: AttendanceStatus) {
  counts[status === "pending_review" ? "pendingReview" : status] += 1;
}

const wibFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
});

/** WIB calendar date (`YYYY-MM-DD`) of an instant. */
export function wibDate(iso: string): string {
  const parts = wibFormatter.formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isQualifyingMeeting(meeting: AttendanceReportMeetingInput, now: Date) {
  return meeting.status === "completed" && meeting.isRequired !== false &&
    Date.parse(meeting.startsAt) <= now.getTime();
}

export function buildAttendanceReport(
  input: AttendanceReportInput,
  filters: AttendanceReportFilters,
  now: Date = new Date()
): AttendanceReport {
  const q = filters.q?.trim().toLowerCase();
  const statusFilter = filters.status === "all" ? undefined : filters.status;
  const accountFilter = filters.accountStatus === "all" ? undefined : filters.accountStatus;

  const qualifying = input.meetings.filter((meeting) => {
    if (!isQualifyingMeeting(meeting, now)) return false;
    if (filters.meetingId && meeting.id !== filters.meetingId) return false;
    if (!filters.start && !filters.end) return true;
    const date = wibDate(meeting.startsAt);
    return (!filters.start || date >= filters.start) && (!filters.end || date <= filters.end);
  }).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt) || a.id.localeCompare(b.id));

  const members = new Map<string, MemberRecapRow>();
  const matchingNames = new Set<string>();
  for (const member of input.members) {
    if (member.role === "admin") continue;
    if (accountFilter && member.accountStatus !== accountFilter) continue;
    if (filters.memberId && member.id !== filters.memberId) continue;
    members.set(member.id, {
      userId: member.id,
      name: member.name,
      memberCode: member.memberCode,
      accountStatus: member.accountStatus,
      requiredMeetings: 0,
      openMeetings: 0,
      ...emptyCounts(),
    });
    if (q && `${member.name} ${member.memberCode ?? ""}`.toLowerCase().includes(q)) {
      matchingNames.add(member.id);
    }
  }

  const recordByKey = new Map(input.records.map(record => [
    `${record.meetingId}:${record.userId}`, record,
  ]));
  const summary: AttendanceReportSummary = {
    totalMembers: 0, qualifyingMeetings: 0, ...emptyCounts(),
  };
  const attendance: MeetingDetailRow[] = [];
  const meetingStats: MeetingStatsRow[] = [];
  const visibleUsers = new Set<string>();

  // Aggregate all views in a single traversal. Sorting ties consistently keeps
  // pages stable when the server and browser receive records in different orders.
  for (const meeting of qualifying) {
    const common = {
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      meetingStartsAt: meeting.startsAt,
    };
    const stats = { ...common, participants: 0, unfinalized: 0, ...emptyCounts() };
    const titleMatches = !q || meeting.title.toLowerCase().includes(q);
    for (const userId of [...new Set(meeting.participantIds)].sort()) {
      const member = members.get(userId);
      if (!member || (!titleMatches && !matchingNames.has(userId))) continue;
      const record = recordByKey.get(`${meeting.id}:${userId}`);
      const status = record?.status ?? null;
      // A hidden status is still finalized. Preserve each member's true
      // obligation while applying the status filter to the displayed results.
      member.requiredMeetings++;
      if (statusFilter && status !== statusFilter) continue;
      visibleUsers.add(userId);
      stats.participants++;
      if (status) {
        countStatus(member, status);
        countStatus(stats, status);
        countStatus(summary, status);
      } else {
        member.openMeetings++;
        stats.unfinalized++;
      }
      attendance.push({
        ...common, userId, userName: member.name, memberCode: member.memberCode,
        checkedInAt: record?.checkedInAt ?? null,
        checkinMethod: record?.checkinMethod ?? null,
        status,
        correctionNote: record?.adminNote ?? null,
      });
    }
    if (stats.participants || (!statusFilter && !accountFilter && !filters.memberId && titleMatches)) {
      stats.attendanceRate = attendanceRate(stats);
      meetingStats.push(stats);
    }
  }

  const scoped = Boolean(q || filters.meetingId || statusFilter || filters.start || filters.end);
  const memberRecap = [...members.values()]
    .filter(row => !scoped || visibleUsers.has(row.userId))
    .sort((a, b) => a.name.localeCompare(b.name, "id") || a.userId.localeCompare(b.userId));
  for (const row of memberRecap) row.attendanceRate = attendanceRate(row);
  summary.totalMembers = memberRecap.length;
  summary.qualifyingMeetings = meetingStats.length;
  summary.attendanceRate = attendanceRate(summary);

  return { filters, generatedAt: now.toISOString(), summary, members: memberRecap, attendance, meetingStats };
}
