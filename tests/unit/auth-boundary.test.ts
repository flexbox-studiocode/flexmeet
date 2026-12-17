import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { tabCredentialHeaders } from "@/server/http";

describe("FlexMeet auth boundary", () => {
  it("mounts explicit product routes without a generic Better Auth handler", () => {
    expect(existsSync(resolve(__dirname, "../../src/app/api/auth/[...all]/route.ts"))).toBe(false);
  });

  it("keeps only the tab credential when another tab supplied the shared cookie", () => {
    const headers = tabCredentialHeaders(new Headers({
      authorization: "Bearer tab-token",
      cookie: "better-auth.session_token=other; better-auth.session_data=other-cache",
    }));
    expect(headers.has("cookie")).toBe(false);
    expect(headers.get("authorization")).toBe("Bearer tab-token");
  });
});
