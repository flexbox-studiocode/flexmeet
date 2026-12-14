import type { FlexMeetStateSnapshot } from "@/lib/api/contracts";
import type { AttendanceRecord, Meeting } from "@/lib/types";

export interface DashboardMetrics {
  activeMembersCount: number;
  invitedMembersCount: number;
  checkedInToday: number;
  totalParticipantsToday: number;
  lateToday: number;
  pendingPermissionsCount: number;
  monthlyRate: number;
  hasActiveMeeting: boolean;
}

function isPresentOrLate(status: AttendanceRecord["status"]): boolean {
  return status === "present" || status === "late";
}

/**
 * Compute dashboard KPIs from a snapshot. No fabricated defaults: an empty
 * database or a meeting with no participants yields honest zeros.
 */
export function computeDashboardMetrics(
  state: FlexMeetStateSnapshot,
  activeMeeting: Meeting | null
): DashboardMetrics {
  const membersOnly = state.users.filter((u) => u.role === "member");
  const activeMembersCount = membersOnly.filter(
    (u) => u.accountStatus === "active"
  ).length;
  const invitedMembersCount = membersOnly.filter(
    (u) => u.accountStatus === "invited"
  ).length;

  const participantIds = new Set(activeMeeting?.participantIds ?? []);
  // Records scoped to the active meeting AND only actual participants.
  const activeRecords = activeMeeting
    ? state.attendanceRecords.filter(
        (r) =>
          r.meetingId === activeMeeting.id && participantIds.has(r.userId)
      )
    : [];
  const checkedInToday = activeRecords.filter((r) =>
    isPresentOrLate(r.status)
  ).length;
  const lateToday = activeRecords.filter((r) => r.status === "late").length;
  const totalParticipantsToday = activeMeeting
    ? activeMeeting.participantIds.length
    : 0;

  const pendingPermissionsCount = state.leaveRequests.filter(
    (lr) => lr.status === "pending"
  ).length;

  const now = new Date();
  const jakartaMonth = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).format(now);
  const completedMeetingIds = new Set(
    state.meetings
      .filter(
        (m) =>
          m.status === "completed" &&
          new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Jakarta",
            year: "numeric",
            month: "2-digit",
          }).format(new Date(m.startsAt)) === jakartaMonth
      )
      .map((m) => m.id)
  );
  // Only records for participants of completed meetings count.
  const participantByMeeting = new Map<string, Set<string>>();
  for (const meeting of state.meetings) {
    if (meeting.status !== "completed") continue;
    participantByMeeting.set(meeting.id, new Set(meeting.participantIds));
  }
  const completedRecords = state.attendanceRecords.filter((r) => {
    if (!completedMeetingIds.has(r.meetingId)) return false;
    const participants = participantByMeeting.get(r.meetingId);
    return participants ? participants.has(r.userId) : false;
  });
  const attendedCompleted = completedRecords.filter((r) =>
    isPresentOrLate(r.status)
  ).length;
  const monthlyRate =
    completedRecords.length > 0
      ? Math.round((attendedCompleted / completedRecords.length) * 100)
      : 0;

  return {
    activeMembersCount,
    invitedMembersCount,
    checkedInToday,
    totalParticipantsToday,
    lateToday,
    pendingPermissionsCount,
    monthlyRate,
    hasActiveMeeting: activeMeeting !== null,
  };
}