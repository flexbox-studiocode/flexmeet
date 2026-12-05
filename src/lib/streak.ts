import type {
  AttendanceRecord,
  AttendanceStatus,
  Meeting,
  MemberStreak,
} from "./types";
import { formatShortDate } from "./format";

/**
 * Computes a member's attendance-only streak per PRD §8 & DATABASE_DESIGN §7:
 * - Only countable meetings (countsForStreak === true) where the member is in participantIds
 * - Cancelled meetings are excluded
 * - Present & Late increment current streak by +1
 * - Excused, Absent, Pending Review reset current streak to 0
 * - Meetings without a finalized record (future/open without check-in) are omitted
 */
export function calculateMemberStreak(
  userId: string,
  meetings: Meeting[],
  records: AttendanceRecord[]
): MemberStreak {
  const recordByMeeting = new Map<string, AttendanceRecord>();
  for (const r of records) {
    if (r.userId === userId) {
      recordByMeeting.set(r.meetingId, r);
    }
  }

  const eligibleMeetings = meetings
    .filter(
      (m) =>
        m.countsForStreak &&
        m.status !== "cancelled" &&
        m.participantIds.includes(userId)
    )
    .sort(
      (a, b) =>
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime() ||
        a.id.localeCompare(b.id)
    );

  let currentStreak = 0;
  let longestStreak = 0;
  const evaluated: Array<{
    meetingId: string;
    title: string;
    dateLabel: string;
    status: AttendanceStatus;
    attended: boolean;
  }> = [];

  for (const meeting of eligibleMeetings) {
    const rec = recordByMeeting.get(meeting.id);
    if (!rec) {
      // Not yet finalized and no check-in yet
      continue;
    }

    const attended = rec.status === "present" || rec.status === "late";
    if (attended) {
      currentStreak += 1;
      if (currentStreak > longestStreak) {
        longestStreak = currentStreak;
      }
    } else {
      // excused, absent, pending_review break the streak
      currentStreak = 0;
    }

    evaluated.push({
      meetingId: meeting.id,
      title: meeting.title,
      dateLabel: formatShortDate(meeting.startsAt),
      status: rec.status,
      attended,
    });
  }

  return {
    userId,
    currentStreak,
    longestStreak,
    recentMeetings: evaluated.slice(-4),
    calculatedAt: new Date().toISOString(),
  };
}
