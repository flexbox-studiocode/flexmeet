import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, addMinutes, isValidHhmm, jakartaDateTime } from "@/server/time";
import { clientIp, principalKey, rateLimit } from "@/server/rate-limit";
import { Errors } from "@/server/errors";

describe("time (Asia/Jakarta)", () => {
  it("builds a UTC instant from a WIB wall-clock time", () => {
    const d = jakartaDateTime("2026-01-15", "08:30");
    expect(d.toISOString()).toEqual("2026-01-15T01:30:00.000Z");
  });

  it("accepts valid 24-hour HH:mm values only", () => {
    for (const time of ["00:00", "01:00", "06:00", "09:00", "12:00", "16:20", "20:30", "23:59"]) {
      expect(isValidHhmm(time)).toBe(true);
    }
    for (const time of ["24:00", "25:00", "12:60", "9:05", "09:5", "09:00 PM"]) {
      expect(isValidHhmm(time)).toBe(false);
    }
    expect(() => jakartaDateTime("2026-01-15", "24:00")).toThrow();
  });

  it("adds minutes and days", () => {
    const base = new Date("2026-01-01T00:00:00.000Z");
    expect(addMinutes(base, 90).toISOString()).toEqual("2026-01-01T01:30:00.000Z");
    expect(addDays(base, 2).toISOString()).toEqual("2026-01-03T00:00:00.000Z");
  });
});

describe("rate limiter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows up to the limit then blocks", () => {
    const key = `test-${Math.random()}`;
    expect(rateLimit(key, 3, 1000)).toBe(true);
    expect(rateLimit(key, 3, 1000)).toBe(true);
    expect(rateLimit(key, 3, 1000)).toBe(true);
    expect(rateLimit(key, 3, 1000)).toBe(false);
  });

  it("resets after the window elapses", () => {
    const key = `test-${Math.random()}`;
    rateLimit(key, 1, 1000);
    expect(rateLimit(key, 1, 1000)).toBe(false);
    vi.advanceTimersByTime(1001);
    expect(rateLimit(key, 1, 1000)).toBe(true);
  });
});

describe("request helpers", () => {
  it("prefers x-forwarded-for for the client IP", () => {
    const req = new Request("http://localhost", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(clientIp(req)).toEqual("1.2.3.4");
  });

  it("falls back to unknown without any IP headers", () => {
    const req = new Request("http://localhost");
    expect(clientIp(req)).toEqual("unknown");
    expect(principalKey(req)).toEqual("unknown");
    expect(principalKey(req, "user-1")).toEqual("user-1");
  });
});

describe("domain errors", () => {
  it("exposes the machine code as the message for check-in screens", () => {
    expect(Errors.suspended().message).toEqual("SUSPENDED");
    expect(Errors.suspended().code).toEqual("SUSPENDED");
  });

  it("carries an HTTP status", () => {
    expect(Errors.forbidden().status).toEqual(403);
    expect(Errors.notFound().status).toEqual(404);
    expect(Errors.conflict("ALREADY_CHECKED_IN", "x").code).toEqual("ALREADY_CHECKED_IN");
  });
});
