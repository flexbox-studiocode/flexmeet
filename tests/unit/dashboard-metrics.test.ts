import { describe, it, expect } from "vitest";
import { computeDashboardMetrics } from "@/lib/dashboard-metrics";
import type { FlexMeetStateSnapshot } from "@/lib/api/contracts";
import type { AttendanceRecord, Meeting, UserAccount } from "@/lib/types";

function member(id: string, status: UserAccount["accountStatus"]): UserAccount {
  return {
    id,
    name: id,
    email: `${id}@test.local`,
    role: "member",
    memberCode: null,
    accountStatus: status,
    initials: id.slice(0, 2).toUpperCase(),
    avatarUrl: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function meeting(id: string, status: Meeting["status"], participantIds: string[]): Meeting {
  return {
    id,
    seriesId: null,
    recurrenceLabel: "Sekali",
    title: `Meeting ${id}`,
    description: "",
    location: "",
    startsAt: new Date().toISOString(),
    endsAt: new Date().toISOString(),
    checkinOpensAt: new Date().toISOString(),
    checkinClosesAt: new Date().toISOString(),
    lateAfter: new Date().toISOString(),
    countsForStreak: true,
    status,
    participantIds,
    createdBy: "admin",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

function record(
  id: string,
  meetingId: string,
  userId: string,
  status: AttendanceRecord["status"]
): AttendanceRecord {
  return {
    id,
    meetingId,
    userId,
    status,
    checkinMethod: status === "present" || status === "late" ? "qr" : null,
    checkedInAt:
      status === "present" || status === "late"
        ? "2026-01-01T09:00:00.000Z"
        : null,
    recordedBy: null,
    adminNote: null,
    createdAt: "2026-01-01T09:00:00.000Z",
    updatedAt: "2026-01-01T09:00:00.000Z",
  };
}

function emptyState(): FlexMeetStateSnapshot {
  return {
    session: null,
    users: [],
    series: [],
    meetings: [],
    attendanceSessions: [],
    attendanceRecords: [],
    leaveRequests: [],
    auditLogs: [],
    settings: {
      timezone: "Asia/Jakarta (WIB)",
      checkinLeadMinutes: 5,
      checkinCloseMinutes: 20,
      lateAfterMinutes: 10,
      backupTokenLength: 8,
    },
  };
}

describe("computeDashboardMetrics", () => {
  it("returns honest zeros on an empty database with no active meeting", () => {
    const m = computeDashboardMetrics(emptyState(), null);
    expect(m.activeMembersCount).toBe(0);
    expect(m.checkedInToday).toBe(0);
    expect(m.totalParticipantsToday).toBe(0);
    expect(m.lateToday).toBe(0);
    expect(m.pendingPermissionsCount).toBe(0);
    expect(m.monthlyRate).toBe(0);
    expect(m.hasActiveMeeting).toBe(false);
  });

  it("does not fabricate 24 participants when no active meeting", () => {
    const m = computeDashboardMetrics(emptyState(), null);
    expect(m.totalParticipantsToday).not.toBe(24);
    expect(m.checkedInToday).not.toBe(24);
  });

  it("does not fabricate 83% attendance on empty completed records", () => {
    const m = computeDashboardMetrics(emptyState(), null);
    expect(m.monthlyRate).not.toBe(83);
    expect(m.monthlyRate).toBe(0);
  });

  it("counts only participants of the active meeting", () => {
    const state = emptyState();
    state.users = [member("u1", "active"), member("u2", "active")];
    const active = meeting("mtg1", "ongoing", ["u1", "u2"]);
    state.meetings = [active];
    state.attendanceRecords = [
      record("r1", "mtg1", "u1", "present"),
      record("r2", "mtg1", "u2", "late"),
      // u3 is not a participant of mtg1: must be ignored
      record("r3", "mtg1", "u3", "present"),
    ];
    const m = computeDashboardMetrics(state, active);
    expect(m.totalParticipantsToday).toBe(2);
    expect(m.checkedInToday).toBe(2);
    expect(m.lateToday).toBe(1);
    expect(m.hasActiveMeeting).toBe(true);
  });

  it("computes monthly rate from completed meetings at 0 when empty", () => {
    const state = emptyState();
    state.meetings = [meeting("mtg1", "completed", ["u1"])];
    // no records for the completed meeting yet
    const m = computeDashboardMetrics(state, null);
    expect(m.monthlyRate).toBe(0);
  });

  it("excludes completed meetings outside current Jakarta month", () => {
    const state = emptyState();
    state.meetings = [
      meeting("mtg-current", "completed", ["u1", "u2"]),
      {
        ...meeting("mtg-old", "completed", ["u1", "u2"]),
        startsAt: "2020-01-01T09:00:00.000Z",
      },
    ];
    state.attendanceRecords = [
      record("r1", "mtg-current", "u1", "present"),
      record("r2", "mtg-current", "u2", "absent"),
      record("r3", "mtg-old", "u1", "present"),
      record("r4", "mtg-old", "u2", "present"),
    ];
    const m = computeDashboardMetrics(state, null);
    expect(m.monthlyRate).toBe(50);
  });

  it("computes monthly rate from relevant participant records only", () => {
    const state = emptyState();
    state.users = [member("u1", "active"), member("u2", "active")];
    state.meetings = [meeting("mtg1", "completed", ["u1", "u2"])];
    state.attendanceRecords = [
      record("r1", "mtg1", "u1", "present"),
      record("r2", "mtg1", "u2", "absent"),
      // non-participant record should not affect the denominator
      record("r3", "mtg1", "u9", "present"),
    ];
    const m = computeDashboardMetrics(state, null);
    // 1 present out of 2 relevant participant records = 50%
    expect(m.monthlyRate).toBe(50);
  });

  it("counts active and invited members separately", () => {
    const state = emptyState();
    state.users = [
      member("u1", "active"),
      member("u2", "active"),
      member("u3", "invited"),
    ];
    const m = computeDashboardMetrics(state, null);
    expect(m.activeMembersCount).toBe(2);
    expect(m.invitedMembersCount).toBe(1);
  });
});
it("keeps monthly attendance aligned with the required meeting report", () => {
  const state = emptyState();
  state.meetings = [
    meeting("due", "completed", ["u1", "u2", "u3"]),
    { ...meeting("optional", "completed", ["u1"]), isRequired: false },
  ];
  state.attendanceRecords = [
    record("1", "due", "u1", "late"),
    record("2", "due", "u2", "excused"),
    record("3", "due", "u3", "pending_review"),
    record("4", "optional", "u1", "absent"),
  ];
  expect(computeDashboardMetrics(state, null).monthlyRate).toBe(100);
});
