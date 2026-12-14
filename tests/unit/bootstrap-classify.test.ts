import { describe, it, expect } from "vitest";
import { classifyBootstrapError } from "@/lib/api/client";

describe("classifyBootstrapError", () => {
  it("treats 401 as guest, not a crash", () => {
    expect(classifyBootstrapError({ status: 401 })).toBe("guest");
  });

  it("treats 403 as guest", () => {
    expect(classifyBootstrapError({ status: 403 })).toBe("guest");
  });

  it("treats 500+ as server error", () => {
    expect(classifyBootstrapError({ status: 500 })).toBe("server");
    expect(classifyBootstrapError({ status: 503 })).toBe("server");
  });

  it("treats network failure (no status) as server error", () => {
    expect(classifyBootstrapError(new Error("ECONNREFUSED"))).toBe("server");
    expect(classifyBootstrapError(undefined)).toBe("server");
  });

  it("treats other 4xx as none (expected, not error banner)", () => {
    expect(classifyBootstrapError({ status: 404 })).toBe("none");
  });
});