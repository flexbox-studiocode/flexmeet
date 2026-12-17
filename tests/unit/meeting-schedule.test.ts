import { describe, expect, it } from "vitest";
import { isValidHhmm, validateMeetingSchedule } from "@/lib/meeting-schedule";
import { formatTimeRangeWib, formatTimeWib } from "@/lib/format";

const NOW = new Date("2026-12-14T02:00:00Z"); // 09:00 WIB, 14 Dec

const base = {
  date: "2026-12-14",
  startTime: "09:00",
  endTime: "10:00",
  checkinOpenTime: "08:55",
  checkinCloseTime: "09:20",
  lateAfterTime: "09:10",
};

describe("24-hour time parsing", () => {
  it("accepts every valid HH:mm", () => {
    expect(isValidHhmm("00:00")).toBe(true);
    expect(isValidHhmm("09:00")).toBe(true);
    expect(isValidHhmm("16:20")).toBe(true);
    expect(isValidHhmm("23:59")).toBe(true);
  });

  it("rejects invalid or 12-hour values", () => {
    expect(isValidHhmm("24:00")).toBe(false);
    expect(isValidHhmm("9:00")).toBe(false);
    expect(isValidHhmm("09:60")).toBe(false);
    expect(isValidHhmm("09:00 AM")).toBe(false);
    expect(isValidHhmm("")).toBe(false);
  });
});

describe("validateMeetingSchedule", () => {
  it("accepts the documented 09:00 window", () => {
    expect(validateMeetingSchedule(base, NOW)).toEqual({});
  });

  it("accepts 16:20 end time and 23:59 boundary", () => {
    expect(
      validateMeetingSchedule(
        { ...base, startTime: "15:00", endTime: "16:20", checkinOpenTime: "14:50", checkinCloseTime: "15:30", lateAfterTime: "15:10" },
        NOW
      )
    ).toEqual({});
    expect(
      validateMeetingSchedule(
        { ...base, startTime: "23:00", endTime: "23:59", checkinOpenTime: "22:55", checkinCloseTime: "23:30", lateAfterTime: "23:10" },
        NOW
      )
    ).toEqual({});
  });

  it("reports an error next to each invalid time", () => {
    const errors = validateMeetingSchedule({ ...base, startTime: "25:99", endTime: "9:5", checkinOpenTime: "", lateAfterTime: "x" }, NOW);
    expect(errors.startTime).toBeTruthy();
    expect(errors.endTime).toBeTruthy();
    expect(errors.checkinOpenTime).toBeTruthy();
    expect(errors.lateAfterTime).toBeTruthy();
  });

  it("rejects an end time earlier or equal to the start", () => {
    expect(validateMeetingSchedule({ ...base, endTime: "08:30" }, NOW).endTime).toMatch(/lintas tengah malam|setelah/);
    expect(validateMeetingSchedule({ ...base, endTime: "09:00" }, NOW).endTime).toBe("Waktu selesai harus setelah waktu mulai.");
  });

  it("rejects an invalid late-after boundary", () => {
    expect(validateMeetingSchedule({ ...base, lateAfterTime: "08:00" }, NOW).lateAfterTime).toBeTruthy();
    expect(validateMeetingSchedule({ ...base, lateAfterTime: "09:30" }, NOW).lateAfterTime).toBeTruthy();
  });

  it("rejects a close-before-open check-in window", () => {
    expect(validateMeetingSchedule({ ...base, checkinCloseTime: "08:50" }, NOW).checkinCloseTime).toBeTruthy();
  });

  it("permits closing at, but never after, the meeting end", () => {
    expect(validateMeetingSchedule({ ...base, checkinCloseTime: "10:00" }, NOW)).toEqual({});
    expect(validateMeetingSchedule({ ...base, checkinCloseTime: "10:01" }, NOW).checkinCloseTime).toBeTruthy();
  });

  it("rejects past and impossible dates", () => {
    expect(validateMeetingSchedule({ ...base, date: "2026-12-13" }, NOW).date).toBeTruthy();
    expect(validateMeetingSchedule({ ...base, date: "2026-02-30" }, NOW).date).toBeTruthy();
  });
});

describe("WIB formatters stay 24-hour", () => {
  it("renders 09:00 and 16:20 without AM/PM", () => {
    expect(formatTimeWib("2026-12-14T02:00:00Z")).toBe("09:00 WIB");
    expect(formatTimeWib("2026-12-14T09:20:00Z")).toBe("16:20 WIB");
    expect(formatTimeRangeWib("2026-12-14T02:00:00Z", "2026-12-14T03:00:00Z")).toBe("09:00–10:00 WIB");
    expect(formatTimeWib("2026-12-14T16:59:00Z")).toBe("23:59 WIB");
  });
});
