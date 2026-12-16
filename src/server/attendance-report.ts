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

/**
 * Server-side attendance report. All business rules live in
 * `src/lib/attendance-report.ts` so the API, the Excel export and the
 * `/admin/records` page can never drift apart.
 */
export async function buildAttendanceReport(
  filters: AttendanceReportFilters,
  now: Date = new Date()
): Promise<AttendanceReport> {
  const db = getDb();

  const [userRows, participantRows, meetingRows, recordRows] =
    await Promise.all([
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

  const participantsByMeeting = new Map<string, string[]>();
  for (const row of participantRows) {
    const list = participantsByMeeting.get(row.meetingId) ?? [];
    list.push(row.userId);
    participantsByMeeting.set(row.meetingId, list);
  }

  const input: AttendanceReportInput = {
    members: userRows.map((row) => ({
      id: row.id,
      name: row.name,
      memberCode: row.memberCode ?? null,
      accountStatus: (row.accountStatus ?? "active") as AttendanceReportInput["members"][number]["accountStatus"],
      role: row.role,
    })),
    meetings: meetingRows.map((meeting) => ({
      id: meeting.id,
      title: meeting.title,
      startsAt: meeting.startsAt.toISOString(),
      status: meeting.status,
      isRequired: meeting.isRequired,
      participantIds: participantsByMeeting.get(meeting.id) ?? [],
    })),
    records: recordRows.map((record) => ({
      meetingId: record.meetingId,
      userId: record.userId,
      status: record.status,
      checkedInAt: record.checkedInAt ? record.checkedInAt.toISOString() : null,
      checkinMethod: record.checkinMethod ?? null,
      adminNote: record.adminNote ?? null,
    })),
  };

  return buildReport(input, filters, now);
}
