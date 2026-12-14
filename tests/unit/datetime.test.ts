import { describe, expect, it } from "vitest";
import {
  isPastJakartaDate,
  isValidCalendarDate,
  jakartaTodayIso,
} from "@/lib/datetime";

describe("jakartaTodayIso", () => {
  it("keeps the WIB calendar date just before UTC midnight", () => {
    // 2026-12-13T16:59:59Z = 2026-12-13 23:59:59 WIB
    expect(jakartaTodayIso(new Date("2026-12-13T16:59:59Z"))).toBe("2026-12-13");
  });

  it("rolls to the next WIB day at UTC 17:00", () => {
    // 2026-12-13T17:00:00Z = 2026-12-14 00:00 WIB
    expect(jakartaTodayIso(new Date("2026-12-13T17:00:00Z"))).toBe("2026-12-14");
  });

  it("does not depend on the host timezone at month rollover", () => {
    // 2025-12-31T17:30:00Z = 2026-01-01 00:30 WIB
    expect(jakartaTodayIso(new Date("2025-12-31T17:30:00Z"))).toBe("2026-01-01");
  });

  it("handles leap-year year rollover", () => {
    // 2028-02-28T17:00:00Z = 2028-02-29 00:00 WIB
    expect(jakartaTodayIso(new Date("2028-02-28T17:00:00Z"))).toBe("2028-02-29");
    expect(jakartaTodayIso(new Date("2028-02-29T17:00:00Z"))).toBe("2028-03-01");
  });
});

describe("isValidCalendarDate", () => {
  it("accepts real dates", () => {
    expect(isValidCalendarDate("2026-12-14")).toBe(true);
    expect(isValidCalendarDate("2028-02-29")).toBe(true);
  });

  it("rejects malformed or impossible dates", () => {
    expect(isValidCalendarDate("14-12-2026")).toBe(false);
    expect(isValidCalendarDate("2026-13-01")).toBe(false);
    expect(isValidCalendarDate("2026-02-30")).toBe(false);
    expect(isValidCalendarDate("")).toBe(false);
  });
});

describe("isPastJakartaDate", () => {
  const now = new Date("2026-12-14T02:00:00Z"); // 09:00 WIB, 14 Dec

  it("treats yesterday as past", () => {
    expect(isPastJakartaDate("2026-12-13", now)).toBe(true);
  });

  it("allows today", () => {
    expect(isPastJakartaDate("2026-12-14", now)).toBe(false);
  });

  it("allows tomorrow and later", () => {
    expect(isPastJakartaDate("2026-12-15", now)).toBe(false);
    expect(isPastJakartaDate("2027-01-01", now)).toBe(false);
  });

  it("compares against the WIB date, not the UTC date", () => {
    // 2026-12-14T18:00:00Z = 2026-12-15 01:00 WIB → the 14th is past.
    const afterMidnight = new Date("2026-12-14T18:00:00Z");
    expect(isPastJakartaDate("2026-12-14", afterMidnight)).toBe(true);
    expect(isPastJakartaDate("2026-12-15", afterMidnight)).toBe(false);
  });

  it("returns false for malformed input", () => {
    expect(isPastJakartaDate("2026-02-31", now)).toBe(false);
  });
});
