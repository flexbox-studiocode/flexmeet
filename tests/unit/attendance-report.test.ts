import { describe, expect, it } from "vitest";
import {
  buildAttendanceReport,
  wibDate,
  type AttendanceReportInput,
} from "@/lib/attendance-report";

const NOW = new Date("2026-12-15T03:00:00.000Z"); // 10:00 WIB

const baseInput: AttendanceReportInput = {
  members: [
    { id: "u1", name: "Ayu", memberCode: "FB-001", accountStatus: "active", role: "member" },
    { id: "u2", name: "Bayu", memberCode: "FB-002", accountStatus: "active", role: "member" },
    { id: "u3", name: "Citra", memberCode: "FB-003", accountStatus: "active", role: "member" },
    { id: "admin", name: "Admin", memberCode: null, accountStatus: "active", role: "admin" },
  ],
  meetings: [
    {
      id: "m1",
      title: "Selesai",
      startsAt: "2026-12-10T09:00:00+07:00",
      status: "completed",
      isRequired: true,
      participantIds: ["u1", "u2", "u3"],
    },
    {
      id: "m2",
      title: "Scheduled",
      startsAt: "2026-12-12T09:00:00+07:00",
      status: "scheduled",
      isRequired: true,
      participantIds: ["u1"],
    },
    {
      id: "m3",
      title: "Dibatalkan",
      startsAt: "2026-12-11T09:00:00+07:00",
      status: "cancelled",
      isRequired: true,
      participantIds: ["u1"],
    },
    {
      id: "m4",
      title: "Opsional",
      startsAt: "2026-12-10T10:00:00+07:00",
      status: "completed",
      isRequired: false,
      participantIds: ["u1"],
    },
    {
      id: "m5",
      title: "Masa depan",
      startsAt: "2026-12-20T09:00:00+07:00",
      status: "completed",
      isRequired: true,
      participantIds: ["u1"],
    },
  ],
  records: [
    {
      meetingId: "m1",
      userId: "u1",
      status: "present",
      checkedInAt: "2026-12-10T09:00:00+07:00",
      checkinMethod: "qr",
      adminNote: null,
    },
    {
      meetingId: "m1",
      userId: "u2",
      status: "pending_review",
      checkedInAt: null,
      checkinMethod: "manual",
      adminNote: "Menunggu tinjauan",
    },
    // u3 has no record yet: unfinalized, NOT pending_review.
  ],
};

describe("buildAttendanceReport", () => {
  it("counts only completed, required, due meetings as qualifying", () => {
    const report = buildAttendanceReport(baseInput, {}, NOW);
    expect(report.summary.qualifyingMeetings).toBe(1);
    expect(report.meetingStats).toHaveLength(1);
    expect(report.meetingStats[0].meetingId).toBe("m1");
    expect(report.summary.totalMembers).toBe(3);
  });

  it("does not turn a missing record into pending_review", () => {
    const report = buildAttendanceReport(baseInput, {}, NOW);
    const ayu = report.members.find((r) => r.userId === "u1")!;
    const bayu = report.members.find((r) => r.userId === "u2")!;
    const citra = report.members.find((r) => r.userId === "u3")!;

    expect(ayu.pendingReview).toBe(0);
    expect(bayu.pendingReview).toBe(1);
    expect(citra.pendingReview).toBe(0);
    expect(citra.openMeetings).toBe(1);
    expect(citra.requiredMeetings).toBe(1);
    expect(report.summary.pendingReview).toBe(1);
  });

  it("excludes excused and pending_review from the rate denominator", () => {
    const report = buildAttendanceReport(baseInput, {}, NOW);
    const ayu = report.members.find((r) => r.userId === "u1")!;
    // 1 present / (1 present + 0 late + 0 absent)
    expect(ayu.attendanceRate).toBe(100);

    const input: AttendanceReportInput = {
      ...baseInput,
      records: [
        { meetingId: "m1", userId: "u1", status: "present", checkedInAt: null, checkinMethod: "qr", adminNote: null },
        { meetingId: "m1", userId: "u2", status: "excused", checkedInAt: null, checkinMethod: null, adminNote: null },
        { meetingId: "m1", userId: "u3", status: "absent", checkedInAt: null, checkinMethod: null, adminNote: null },
      ],
    };
    const r = buildAttendanceReport(input, {}, NOW);
    // (1 + 0) / (1 + 0 + 1) = 50%
    expect(r.summary.attendanceRate).toBe(50);
    expect(r.members.find((m) => m.userId === "u2")!.attendanceRate).toBe(0);
    expect(r.members.find((m) => m.userId === "u3")!.attendanceRate).toBe(0);
  });

  it("computes rate over present+late / (present+late+absent)", () => {
    const input: AttendanceReportInput = {
      ...baseInput,
      records: [
        { meetingId: "m1", userId: "u1", status: "present", checkedInAt: null, checkinMethod: "qr", adminNote: null },
        { meetingId: "m1", userId: "u2", status: "late", checkedInAt: null, checkinMethod: "token", adminNote: null },
        { meetingId: "m1", userId: "u3", status: "absent", checkedInAt: null, checkinMethod: null, adminNote: null },
      ],
    };
    const r = buildAttendanceReport(input, {}, NOW);
    // (1 + 1) / (1 + 1 + 1) = 66.67%
    expect(r.summary.attendanceRate).toBe(66.67);
  });

  it("filters by Asia/Jakarta calendar date, not UTC", () => {
    const input: AttendanceReportInput = {
      members: [{ id: "u1", name: "Ayu", memberCode: null, accountStatus: "active", role: "member" }],
      meetings: [
        {
          id: "m-late",
          title: "Lewat tengah malam WIB",
          // 18:00Z on Dec 5 = 01:00 WIB on Dec 6
          startsAt: "2026-12-05T18:00:00.000Z",
          status: "completed",
          isRequired: true,
          participantIds: ["u1"],
        },
      ],
      records: [],
    };
    expect(wibDate(input.meetings[0].startsAt)).toBe("2026-12-06");
    expect(buildAttendanceReport(input, { start: "2026-12-06", end: "2026-12-06" }, NOW).summary.qualifyingMeetings).toBe(1);
    expect(buildAttendanceReport(input, { start: "2026-12-05", end: "2026-12-05" }, NOW).summary.qualifyingMeetings).toBe(0);
  });

  it("applies meeting, member, account and status filters consistently", () => {
    const byMeeting = buildAttendanceReport(baseInput, { meetingId: "m1" }, NOW);
    expect(byMeeting.summary.qualifyingMeetings).toBe(1);
    const filteredStatus = buildAttendanceReport(baseInput, { meetingId: "m1", status: "present" }, NOW);
    expect(filteredStatus.members).toHaveLength(1);
    expect(filteredStatus.members[0].userId).toBe("u1");
    expect(filteredStatus.attendance).toHaveLength(1);
  });
});

describe("filtered attendance details", () => {
  const input: AttendanceReportInput = {
    ...baseInput,
    meetings: [
      ...baseInput.meetings,
      { ...baseInput.meetings[0], id: "m6", title: "Sprint", startsAt: "2026-12-11T00:00:00Z", participantIds: ["u1", "u1"] },
    ],
    records: [...baseInput.records, { ...baseInput.records[0], meetingId: "m6", status: "absent" }],
  };

  it("searches meeting titles, deduplicates participants and hides unrelated members", () => {
    const result = buildAttendanceReport(input, { q: "sPrINt" }, NOW);
    expect(result.attendance.map(row => row.meetingId)).toEqual(["m6"]);
    expect(result.summary.totalMembers).toBe(1);
    expect(result.summary.qualifyingMeetings).toBe(1);
    expect(result.members[0].requiredMeetings).toBe(1);
  });

  it("keeps hidden statuses distinct from missing records", () => {
    const result = buildAttendanceReport(input, { status: "present" }, NOW);
    expect(result.summary.totalMembers).toBe(1);
    expect(result.summary.qualifyingMeetings).toBe(1);
    expect(result.members[0].requiredMeetings).toBe(2);
    expect(result.members[0].openMeetings).toBe(0);
    expect(result.meetingStats[0].meetingId).toBe("m1");
  });

  it("orders details newest first and counts unfinalized rows separately", () => {
    const result = buildAttendanceReport(input, {}, NOW);
    expect(result.attendance.map(row => row.meetingId)).toEqual(["m6", "m1", "m1", "m1"]);
    expect(result.meetingStats[1].pendingReview).toBe(1);
    expect(result.meetingStats[1].unfinalized).toBe(1);
  });
});
