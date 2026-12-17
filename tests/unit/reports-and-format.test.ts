import { describe, expect, it } from "vitest";
import { computeReportSummary, computeReportTrend, selectMeetingsForRange } from "@/lib/reports";
import { formatTokenDisplay, formatTokenSpaced } from "@/lib/format";
import type { AttendanceRecord, Meeting } from "@/lib/types";

function makeMeeting(
  id: string,
  startsAt: string,
  status: Meeting["status"] = "completed"
): Meeting {
  return {
    id,
    seriesId: null,
    recurrenceLabel: "Sekali",
    title: `Meeting ${id}`,
    description: "",
    location: "Ruang A",
    startsAt,
    endsAt: startsAt,
    checkinOpensAt: startsAt,
    checkinClosesAt: startsAt,
    lateAfter: startsAt,
    countsForStreak: true,
    status,
    participantIds: ["u1", "u2", "u3", "u4"],
    createdBy: "admin-1",
    createdAt: startsAt,
  };
}

function makeRecord(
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
    checkedInAt: null,
    recordedBy: null,
    adminNote: null,
    createdAt: "2026-12-01T09:00:00+07:00",
    updatedAt: "2026-12-01T09:00:00+07:00",
  };
}

describe("Reports summary and trend computation", () => {
  it("returns honest zero metrics and empty trend when there are no meetings or records", () => {
    expect(computeReportSummary([], [], "4weeks")).toEqual({
      rate: 0,
      totalCheckins: 0,
      present: 0,
      late: 0,
      excused: 0,
      absent: 0,
      pendingReview: 0,
      finishedMeetings: 0,
    });
    expect(computeReportTrend([], [], "4weeks")).toEqual([]);
    expect(computeReportTrend([], [], "all")).toEqual([]);
  });

  it("excludes cancelled and scheduled meetings from report metrics", () => {
    const meetings = [
      makeMeeting("m1", "2026-11-14T09:00:00+07:00", "completed"),
      makeMeeting("m2", "2026-11-21T09:00:00+07:00", "cancelled"),
      makeMeeting("m3", "2026-12-19T09:00:00+07:00", "scheduled"),
    ];
    const records = [
      makeRecord("r1", "m1", "u1", "present"),
      makeRecord("r2", "m1", "u2", "absent"),
      makeRecord("r3", "m2", "u1", "present"),
    ];
    const summary = computeReportSummary(meetings, records, "all", new Date("2026-12-20"));
    expect(summary).toEqual({
      rate: 50,
      totalCheckins: 1,
      present: 1,
      late: 0,
      excused: 0,
      absent: 1,
      pendingReview: 0,
      finishedMeetings: 1,
    });
  });

  it("uses WIB calendar ranges independently of the number of meetings", () => {
    const now = new Date("2026-12-20T12:00:00+07:00");
    const meetings = Array.from({ length: 10 }, (_, idx) => {
      const month = idx < 5 ? "11" : "12";
      const day = String((idx % 5) * 4 + 2).padStart(2, "0");
      return makeMeeting(`m${idx + 1}`, `2026-${month}-${day}T09:00:00+07:00`, "completed");
    });

    const records: AttendanceRecord[] = meetings.flatMap((m, idx) => [
      makeRecord(`r-${m.id}-1`, m.id, "u1", "present"),
      makeRecord(`r-${m.id}-2`, m.id, "u2", idx >= 6 ? "late" : "absent"),
    ]);

    expect(selectMeetingsForRange(meetings, "4weeks", now)).toHaveLength(5);
    expect(selectMeetingsForRange(meetings, "8weeks", now)).toHaveLength(10);
    expect(selectMeetingsForRange(meetings, "all", now)).toHaveLength(10);

    const summary4w = computeReportSummary(meetings, records, "4weeks", now);
    expect(summary4w.finishedMeetings).toBe(5);
    expect(summary4w.rate).toBe(90);
    expect(summary4w.late).toBe(4);

    const trend4w = computeReportTrend(meetings, records, "4weeks", now);
    expect(trend4w).toHaveLength(5);
    expect(trend4w.map(b => b.pct)).toEqual([50, 100, 100, 100, 100]);
    expect(trend4w.at(-1)?.highlight).toBe(true);

    const trendAll = computeReportTrend(meetings, records, "all", now);
    expect(trendAll.map((b) => b.label)).toEqual(["Nov", "Des"]);
    expect(trendAll[0]?.pct).toBe(50);
    expect(trendAll[1]?.pct).toBe(90);
    expect(trendAll[1]?.highlight).toBe(true);
  });
});

describe("Token display formatters for 6-12 digits", () => {
  it("formats 6, 8, 10, and 12 digit tokens without truncating at 8", () => {
    expect(formatTokenDisplay("123456")).toBe("1234 56");
    expect(formatTokenDisplay("48271904")).toBe("4827 1904");
    expect(formatTokenDisplay("1234567890")).toBe("1234 5678 90");
    expect(formatTokenDisplay("123456789012")).toBe("1234 5678 9012");

    expect(formatTokenSpaced("1234567890", 10)).toBe("1 2 3 4 5 6 7 8 9 0");
    expect(formatTokenSpaced("123456789012", 12)).toBe("1 2 3 4 5 6 7 8 9 0 1 2");
  });
});

it("matches report and chart exclusions at the WIB date boundary", () => {
  const now = new Date("2026-12-28T10:00:00+07:00");
  const meetings = [
    makeMeeting("out", "2026-11-30T16:59:59Z"),
    makeMeeting("in", "2026-11-30T17:00:00Z"),
    makeMeeting("live", "2026-12-05T00:00:00Z", "ongoing"),
    { ...makeMeeting("optional", "2026-12-05T00:00:00Z"), isRequired: false },
    makeMeeting("future", "2026-12-28T04:00:00Z"),
  ];
  const records = [
    makeRecord("1", "in", "u1", "late"),
    makeRecord("2", "in", "u2", "excused"),
    makeRecord("3", "in", "u3", "pending_review"),
    makeRecord("4", "in", "other", "absent"),
  ];
  expect(selectMeetingsForRange(meetings, "4weeks", now).map(m => m.id)).toEqual(["in"]);
  expect(computeReportSummary(meetings, records, "4weeks", now).rate).toBe(100);
  expect(computeReportTrend(meetings, records, "4weeks", now)[0].pct).toBe(100);
});
