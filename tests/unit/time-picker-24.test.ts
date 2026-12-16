import { describe, expect, it } from "vitest";
import {
  HOURS,
  MINUTES,
  QUICK_MINUTES,
  commitTimeDraft,
  formatTime,
  formatTimeDraft,
  parseTime,
} from "@/components/ui/TimePicker24";

describe("TimePicker24 helpers", () => {
  it("offers 00-23 hours, 00-59 minutes and 5-minute quick picks", () => {
    expect(HOURS).toHaveLength(24);
    expect(HOURS[0]).toBe("00");
    expect(HOURS[23]).toBe("23");
    expect(MINUTES).toHaveLength(60);
    expect(MINUTES[59]).toBe("59");
    expect(QUICK_MINUTES).toEqual(["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"]);
  });

  it("parses only strict 24-hour HH:mm", () => {
    expect(parseTime("00:00")).toEqual({ hour: 0, minute: 0 });
    expect(parseTime("23:59")).toEqual({ hour: 23, minute: 59 });
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("9:00")).toBeNull();
    expect(parseTime("25:99")).toBeNull();
    expect(parseTime("")).toBeNull();
  });

  it("formats digits as HH:mm drafts", () => {
    expect(formatTimeDraft("930")).toEqual({ text: "93:0", complete: false });
    expect(formatTimeDraft("0930")).toEqual({ text: "09:30", complete: true });
    expect(formatTimeDraft("2a3b4c5d")).toEqual({ text: "23:45", complete: true });
    expect(formatTime(9, 5)).toBe("09:05");
  });

  it("commits drafts on blur, keeping invalid entries for validators", () => {
    expect(commitTimeDraft("")).toBe("");
    expect(commitTimeDraft("0930")).toBe("09:30");
    expect(commitTimeDraft("900")).toBe("900");
    expect(commitTimeDraft("230")).toBe("02:30");
    expect(commitTimeDraft("25:99")).toBe("25:99");
    expect(commitTimeDraft("9")).toBe("9");
  });
});
