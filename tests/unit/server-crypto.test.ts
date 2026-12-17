import { beforeEach, describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  hashSecret,
  randomNumericToken,
  randomToken,
} from "@/server/crypto";

describe("crypto", () => {
  beforeEach(() => {
    process.env.BETTER_AUTH_SECRET = "unit-test-secret-key";
  });

  it("generates unique high-entropy tokens", () => {
    const a = randomToken(32);
    const b = randomToken(32);
    expect(a).not.toEqual(b);
    expect(a.length).toBeGreaterThanOrEqual(40); // 32 bytes base64url
  });

  it("generates numeric tokens of the requested length", () => {
    const token = randomNumericToken(8);
    expect(token).toMatch(/^\d{8}$/);
  });

  it("hashes deterministically and changes with the input", () => {
    expect(hashSecret("abc")).toEqual(hashSecret("abc"));
    expect(hashSecret("abc")).not.toEqual(hashSecret("abd"));
    expect(hashSecret("abc")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("round-trips an encrypted secret", () => {
    const ciphertext = encryptSecret("FLEXBOX-QR-XYZ");
    expect(ciphertext.startsWith("v1:")).toBe(true);
    expect(ciphertext).not.toContain("FLEXBOX-QR-XYZ");
    expect(decryptSecret(ciphertext)).toEqual("FLEXBOX-QR-XYZ");
  });

  it("invalidates the derived encryption key if the secret rotates", () => {
    const ciphertext = encryptSecret("secret-value");
    process.env.BETTER_AUTH_SECRET = "new-unit-test-secret-key";
    expect(() => decryptSecret(ciphertext)).toThrow();
    expect(decryptSecret(encryptSecret("rotated"))).toEqual("rotated");
  });

  it("rejects a tampered ciphertext", () => {
    const ciphertext = encryptSecret("secret-value");
    const parts = ciphertext.split(":");
    // Flip a byte in the ciphertext payload.
    const tampered = [...parts.slice(0, 3), "AAAA" + parts[3].slice(4)].join(":");
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("rejects malformed payloads", () => {
    expect(() => decryptSecret("not-a-payload")).toThrow();
  });
});
