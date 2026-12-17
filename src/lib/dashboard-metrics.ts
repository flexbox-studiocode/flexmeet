import { wibDate } from "./attendance-report";
import { computeReportSummary } from "./reports";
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
  state: FlexMeetStateSnapshot & { serverNow?: string },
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

  const now = state.serverNow ? new Date(state.serverNow) : new Date();
  const month = wibDate(now.toISOString()).slice(0, 7);
  const monthlyRate = computeReportSummary(
    state.meetings.filter(m => wibDate(m.startsAt).startsWith(month)),
    state.attendanceRecords,
    "all",
    now
  ).rate;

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