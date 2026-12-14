import { describe, it, expect } from "vitest";
import { defaultSnapshot } from "@/server/snapshot";

describe("defaultSnapshot", () => {
  it("returns empty collections with no session", () => {
    const snap = defaultSnapshot();
    expect(snap.session).toBeNull();
    expect(snap.users).toEqual([]);
    expect(snap.meetings).toEqual([]);
    expect(snap.attendanceRecords).toEqual([]);
    expect(snap.leaveRequests).toEqual([]);
    expect(snap.attendanceSessions).toEqual([]);
    expect(snap.series).toEqual([]);
  });

  it("returns defined default settings (Asia/Jakarta WIB)", () => {
    const snap = defaultSnapshot();
    expect(snap.settings.timezone).toBe("Asia/Jakarta (WIB)");
    expect(snap.settings.checkinLeadMinutes).toBe(5);
    expect(snap.settings.checkinCloseMinutes).toBe(20);
    expect(snap.settings.lateAfterMinutes).toBe(10);
    expect(snap.settings.backupTokenLength).toBe(8);
  });
});