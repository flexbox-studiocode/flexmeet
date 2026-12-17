import { beforeEach, describe, expect, it } from "vitest";
import {
  buildLeaves,
  buildRecords,
  buildSessions,
  buildSettings,
  buildUserAccounts,
  defaultSettings,
} from "@/server/serialize";
import { encryptSecret } from "@/server/crypto";

function userRow(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: "u1",
    name: "Nara Putri",
    email: "nara@example.com",
    emailVerified: true,
    image: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    role: "member",
    banned: false,
    banReason: null,
    banExpires: null,
    ...over,
  } as never;
}

function sessionRow(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: "s1",
    meetingId: "m1",
    status: "open",
    openedAt: new Date("2026-01-01T00:00:00.000Z"),
    closedAt: null,
    openedBy: "admin-1",
    closedBy: null,
    backupTokenVisible: false,
    checkinOpensAt: new Date("2026-01-01T00:00:00.000Z"),
    checkinClosesAt: new Date("2026-01-01T01:00:00.000Z"),
    lateAfter: new Date("2026-01-01T00:15:00.000Z"),
    ...over,
  } as never;
}

function codeRow(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: "c1",
    sessionId: "s1",
    codeType: "qr",
    secretHash: "hash",
    secretCiphertext: encryptSecret("FLEXBOX-QR-M1-abc"),
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    createdBy: "admin-1",
    ...over,
  } as never;
}

describe("serialize", () => {
  beforeEach(() => {
    process.env.BETTER_AUTH_SECRET = "unit-test-secret-key";
  });

  it("maps admin privileges while defaulting missing profiles to active members", () => {
    const accounts = buildUserAccounts([
      { u: userRow({ id: "a", role: "admin" }), p: null },
      { u: userRow({ id: "m" }), p: null },
    ]);
    expect(accounts[0]).toMatchObject({ role: "admin", accountStatus: "active", memberCode: null });
    expect(accounts[1]).toMatchObject({ role: "member", accountStatus: "active" });
    expect(accounts[0].initials).toEqual("NP");
  });

  it("hides session secrets from members but reveals them for admins", () => {
    const hidden = buildSessions([sessionRow()], [codeRow()], { includeSecrets: false });
    expect(hidden[0].qrCodeValue).toBeNull();

    const revealed = buildSessions([sessionRow()], [codeRow()], { includeSecrets: true });
    expect(revealed[0].qrCodeValue).toEqual("FLEXBOX-QR-M1-abc");
  });

  it("does not reveal revoked, expired or closed session codes", () => {
    for (const code of [codeRow({ revokedAt: new Date() }), codeRow({ expiresAt: new Date(0) })]) {
      expect(buildSessions([sessionRow()], [code], { includeSecrets: true })[0].qrCodeValue).toBeNull();
    }
    const closed = sessionRow({ status: "closed" });
    expect(buildSessions([closed], [codeRow()], { includeSecrets: true })[0].qrCodeValue).toBeNull();
  });

  it("never leaks a corrupted ciphertext", () => {
    const broken = codeRow({ secretCiphertext: "v1:zzz:zzz:zzz" });
    const out = buildSessions([sessionRow()], [broken], { includeSecrets: true });
    expect(out[0].qrCodeValue).toBeNull();
  });

  it("maps attendance records and leaves to DTOs", () => {
    const [record] = buildRecords([
      {
        id: "r1",
        meetingId: "m1",
        userId: "u1",
        status: "present",
        checkinMethod: "qr",
        checkedInAt: new Date("2026-01-01T00:05:00.000Z"),
        recordedBy: null,
        adminNote: null,
        createdAt: new Date("2026-01-01T00:05:00.000Z"),
        updatedAt: new Date("2026-01-01T00:05:00.000Z"),
      } as never,
    ]);
    expect(record.status).toEqual("present");
    expect(record.checkedInAt).toEqual("2026-01-01T00:05:00.000Z");

    const [leave] = buildLeaves(
      [
        {
          id: "l1",
          meetingId: "m1",
          userId: "u1",
          reason: "Sakit",
          description: null,
          evidencePath: "abc.png",
          evidenceName: "bukti.png",
          status: "pending",
          reviewedBy: null,
          reviewedAt: null,
          reviewNote: null,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        } as never,
      ],
      new Map()
    );
    expect(leave.evidencePreviewUrl).toEqual("/api/evidence/l1");
  });

  it("falls back to defaults when settings are absent", () => {
    expect(buildSettings(null)).toEqual(defaultSettings());
    expect(defaultSettings().timezone).toEqual("Asia/Jakarta (WIB)");
  });
});
