import { describe, it, expect } from "vitest";
import { getDb } from "@/lib/db";

describe("Database configuration", () => {
  it("throws when DATABASE_URL is not set", () => {
    const originalValue = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    let threw = false;
    try {
      getDb();
    } catch (err) {
      threw = true;
      // Should mention the variable name but not leak credential details
      const message = (err as Error).message;
      expect(message).toContain("DATABASE_URL");
      expect(message).not.toContain("flexmeet_app");
      expect(message).not.toContain("postgres://");
    } finally {
      // Restore original value if it existed, otherwise make sure it is removed
      if (originalValue !== undefined) {
        process.env.DATABASE_URL = originalValue;
      } else {
        delete process.env.DATABASE_URL;
      }
    }

    expect(threw).toBe(true);
  });
});
