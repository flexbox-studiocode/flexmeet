import "server-only";
import { and, eq, gte, lt, lte } from "drizzle-orm";
import { z } from "zod";
import { databaseTime } from "./meeting-lock";
import { closeDueMeetings } from "./closure";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  meetingParticipants,
  meetings,
  memberProfiles,
  user,
} from "@/lib/db/schema";
import {
  buildAttendanceReport as buildReport,
  type AttendanceReport,
  type AttendanceReportFilters,
  type AttendanceReportInput,
} from "@/lib/attendance-report";

export type {
  AttendanceReport,
  AttendanceReportFilters,
  AttendanceReportSummary,
  MemberRecapRow,
  MeetingDetailRow,
  MeetingStatsRow,
} from "@/lib/attendance-report";

export { wibDate } from "@/lib/attendance-report";

export const reportQuery = z.object({
  start: z.string().date("Tanggal mulai tidak valid.").optional(),
  end: z.string().date("Tanggal akhir tidak valid.").optional(),
  memberId: z.string().optional(),
  meetingId: z.string().uuid("ID pertemuan tidak valid.").optional(),
  status: z.enum(["present", "late", "excused", "absent", "pending_review", "all"]).optional(),
  accountStatus: z.enum(["active", "invited", "suspended", "archived", "all"]).optional(),
  q: z.string().trim().max(200).optional(),
  mode: z.enum(["members", "meetings"]).default("members"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
}).refine(({ start, end }) => !start || !end || start <= end, {
  message: "Tanggal akhir tidak boleh sebelum tanggal mulai.",
});

/**
 * Server-side attendance report. All business rules live in
 * `src/lib/attendance-report.ts` so the API, the Excel export and the
 * `/admin/records` page can never drift apart.
 */
export async function buildAttendanceReport(
  filters: AttendanceReportFilters,
  referenceTime?: Date
): Promise<AttendanceReport> {
  await closeDueMeetings(filters.meetingId);
  // Read a single committed version, even when an admin edits a record mid-export.
  const { userRows, rows, now } = await getDb().transaction(async tx => {
    const now = referenceTime ?? await databaseTime(tx);
    const where = and(
      eq(meetings.status, "completed"),
      eq(meetings.isRequired, true),
      lte(meetings.startsAt, now),
      filters.meetingId ? eq(meetings.id, filters.meetingId) : undefined,
      filters.start ? gte(meetings.startsAt, new Date(`${filters.start}T00:00:00+07:00`)) : undefined,
      filters.end ? lt(meetings.startsAt, new Date(Date.parse(`${filters.end}T00:00:00+07:00`) + 86_400_000)) : undefined
    );
    const userRows = await tx.select({
      id: user.id, name: user.name, role: user.role,
      memberCode: memberProfiles.memberCode, accountStatus: memberProfiles.accountStatus,
    }).from(user).leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
      .where(filters.memberId ? eq(user.id, filters.memberId) : undefined);
    const rows = await tx.select({
      id: meetings.id, title: meetings.title, startsAt: meetings.startsAt,
      userId: meetingParticipants.userId,
      status: attendanceRecords.status, checkedInAt: attendanceRecords.checkedInAt,
      checkinMethod: attendanceRecords.checkinMethod, adminNote: attendanceRecords.adminNote,
    }).from(meetings)
      .leftJoin(meetingParticipants, and(
        eq(meetings.id, meetingParticipants.meetingId),
        filters.memberId ? eq(meetingParticipants.userId, filters.memberId) : undefined
      ))
      .leftJoin(attendanceRecords, and(
        eq(meetings.id, attendanceRecords.meetingId),
        eq(attendanceRecords.userId, meetingParticipants.userId)
      ))
      .where(where);
    return { userRows, rows, now };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });

  const byMeeting = new Map<string, AttendanceReportInput["meetings"][number]>();
  const records: AttendanceReportInput["records"] = [];
  for (const row of rows) {
    let meeting = byMeeting.get(row.id);
    if (!meeting) {
      meeting = {
        id: row.id, title: row.title, startsAt: row.startsAt.toISOString(),
        status: "completed", isRequired: true, participantIds: [],
      };
      byMeeting.set(row.id, meeting);
    }
    if (!row.userId) continue;
    meeting.participantIds.push(row.userId);
    if (row.status) {
      records.push({
        meetingId: row.id, userId: row.userId, status: row.status,
        checkedInAt: row.checkedInAt?.toISOString() ?? null,
        checkinMethod: row.checkinMethod, adminNote: row.adminNote,
      });
    }
  }

  return buildReport({
    members: userRows.map(row => ({ ...row, accountStatus: row.accountStatus ?? "active" })),
    meetings: [...byMeeting.values()],
    records,
  }, filters, now);
}
