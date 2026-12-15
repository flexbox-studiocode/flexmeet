import { describe, expect, it } from "vitest";
import {
  activateSchema,
  correctionSchema,
  leaveRequestSchema,
  loginSchema,
  tokenCheckinSchema,
} from "@/lib/validation";

describe("Frontend Zod validation schemas", () => {
  it("validates login credentials", () => {
    expect(
      loginSchema.safeParse({ email: "nara@example.com", password: "password123" })
        .success
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "invalid", password: "123" }).success
    ).toBe(false);
  });

  it("requires matching password confirmation on activation", () => {
    expect(
      activateSchema.safeParse({
        email: "nara@example.com",
        password: "securePassword1",
        confirmPassword: "differentPassword",
      }).success
    ).toBe(false);
  });

  it("accepts 6-12 numeric digits on backup token (admin-configurable length)", () => {
    expect(tokenCheckinSchema.safeParse({ token: "4 8 2 7 1 9 0 4" }).success).toBe(
      true
    );
    expect(tokenCheckinSchema.safeParse({ token: "123456" }).success).toBe(true);
    expect(tokenCheckinSchema.safeParse({ token: "123456789012" }).success).toBe(true);
    expect(tokenCheckinSchema.safeParse({ token: "1234" }).success).toBe(false);
    expect(tokenCheckinSchema.safeParse({ token: "1234567890123" }).success).toBe(false);
  });

  it("enforces required reason on leave request and attendance correction", () => {
    expect(
      leaveRequestSchema.safeParse({ meetingId: "mtg-1", reason: "No" }).success
    ).toBe(false);
    expect(
      correctionSchema.safeParse({ status: "late", reason: "" }).success
    ).toBe(false);
    expect(
      correctionSchema.safeParse({
        status: "late",
        reason: "Diverifikasi penanggung jawab",
      }).success
    ).toBe(true);
  });
});
