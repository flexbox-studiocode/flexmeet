import { describe, expect, it } from "vitest";
import { calculateMemberStreak } from "@/lib/streak";
import type { AttendanceRecord, Meeting } from "@/lib/types";

function makeMeeting(
  id: string,
  startsAt: string,
  overrides: Partial<Meeting> = {}
): Meeting {
  return {
    id,
    seriesId: null,
    recurrenceLabel: "Sekali",
    title: `Meeting ${id}`,
    description: "",
    location: "Room A",
    startsAt,
    endsAt: startsAt,
    checkinOpensAt: startsAt,
    checkinClosesAt: startsAt,
    lateAfter: startsAt,
    countsForStreak: true,
    status: "completed",
    participantIds: ["u1"],
    createdBy: "admin",
    createdAt: startsAt,
    ...overrides,
  };
}

function makeRecord(
  meetingId: string,
  status: AttendanceRecord["status"]
): AttendanceRecord {
  return {
    id: `rec-${meetingId}`,
    meetingId,
    userId: "u1",
    status,
    checkinMethod: status === "present" || status === "late" ? "qr" : null,
    checkedInAt: status === "present" || status === "late" ? "2026-12-01T09:00:00+07:00" : null,
    recordedBy: null,
    adminNote: null,
    createdAt: "2026-12-01T09:00:00+07:00",
    updatedAt: "2026-12-01T09:00:00+07:00",
  };
}

describe("calculateMemberStreak (PRD §8)", () => {
  it("increments streak for both present and late attendance", () => {
    const meetings = [
      makeMeeting("m1", "2026-11-01T09:00:00+07:00"),
      makeMeeting("m2", "2026-11-08T09:00:00+07:00"),
      makeMeeting("m3", "2026-11-15T09:00:00+07:00"),
    ];
    const records = [
      makeRecord("m1", "present"),
      makeRecord("m2", "late"),
      makeRecord("m3", "present"),
    ];
    const res = calculateMemberStreak("u1", meetings, records);
    expect(res.currentStreak).toBe(3);
    expect(res.longestStreak).toBe(3);
  });

  it("resets current streak on excused permission while preserving longest streak", () => {
    // PRD example: Present -> Present -> Approved Permission -> Present => current streak 1, longest 2
    const meetings = [
      makeMeeting("m1", "2026-11-01T09:00:00+07:00"),
      makeMeeting("m2", "2026-11-08T09:00:00+07:00"),
      makeMeeting("m3", "2026-11-15T09:00:00+07:00"),
      makeMeeting("m4", "2026-11-22T09:00:00+07:00"),
    ];
    const records = [
      makeRecord("m1", "present"),
      makeRecord("m2", "present"),
      makeRecord("m3", "excused"),
      makeRecord("m4", "present"),
    ];
    const res = calculateMemberStreak("u1", meetings, records);
    expect(res.currentStreak).toBe(1);
    expect(res.longestStreak).toBe(2);
  });

  it("excludes cancelled meetings and optional meetings (countsForStreak = false)", () => {
    const meetings = [
      makeMeeting("m1", "2026-11-01T09:00:00+07:00"),
      makeMeeting("m2", "2026-11-08T09:00:00+07:00", { status: "cancelled" }),
      makeMeeting("m3", "2026-11-15T09:00:00+07:00", { countsForStreak: false }),
      makeMeeting("m4", "2026-11-22T09:00:00+07:00"),
    ];
    const records = [
      makeRecord("m1", "present"),
      makeRecord("m2", "absent"),
      makeRecord("m3", "absent"),
      makeRecord("m4", "late"),
    ];
    const res = calculateMemberStreak("u1", meetings, records);
    expect(res.currentStreak).toBe(2);
    expect(res.longestStreak).toBe(2);
  });

  it("resets streak on pending_review and absent", () => {
    const meetings = [
      makeMeeting("m1", "2026-11-01T09:00:00+07:00"),
      makeMeeting("m2", "2026-11-08T09:00:00+07:00"),
    ];
    const records = [
      makeRecord("m1", "present"),
      makeRecord("m2", "pending_review"),
    ];
    const res = calculateMemberStreak("u1", meetings, records);
    expect(res.currentStreak).toBe(0);
    expect(res.longestStreak).toBe(1);
  });
});
