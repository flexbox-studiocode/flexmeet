import { describe, expect, it } from "vitest";
import {
  ADMIN_HOME_PATH,
  LOGIN_PATH,
  MEMBER_HOME_PATH,
  buildLoginUrl,
  hasSessionCookie,
  isAdminRoute,
  isMemberRoute,
  resolvePostLoginDestination,
  sanitizeNextPath,
} from "@/lib/auth-routing";

describe("auth-routing helpers", () => {
  describe("isAdminRoute and isMemberRoute", () => {
    it("identifies admin routes accurately", () => {
      expect(isAdminRoute("/admin")).toBe(true);
      expect(isAdminRoute("/admin/dashboard")).toBe(true);
      expect(isAdminRoute("/admin/permissions")).toBe(true);
      expect(isAdminRoute("/administrator")).toBe(false);
      expect(isAdminRoute("/dashboard")).toBe(false);
    });

    it("identifies member routes accurately", () => {
      expect(isMemberRoute("/dashboard")).toBe(true);
      expect(isMemberRoute("/permissions/lr-123")).toBe(true);
      expect(isMemberRoute("/scan")).toBe(true);
      expect(isMemberRoute("/admin/permissions")).toBe(false);
      expect(isMemberRoute("/login")).toBe(false);
    });
  });

  describe("sanitizeNextPath", () => {
    it("accepts internal paths with query strings", () => {
      expect(sanitizeNextPath("/admin/permissions")).toBe("/admin/permissions");
      expect(sanitizeNextPath("/admin/attendance?meetingId=mtg-1")).toBe(
        "/admin/attendance?meetingId=mtg-1"
      );
    });

    it("rejects external, protocol-relative, backslash, and control-char inputs", () => {
      expect(sanitizeNextPath("https://evil.example/admin")).toBeNull();
      expect(sanitizeNextPath("//evil.example/admin")).toBeNull();
      expect(sanitizeNextPath("/\\evil.example")).toBeNull();
      expect(sanitizeNextPath("/admin\r\n")).toBeNull();
      expect(sanitizeNextPath("")).toBeNull();
      expect(sanitizeNextPath(null)).toBeNull();
    });

    it("prevents redirect loops back to auth or API routes", () => {
      expect(sanitizeNextPath("/login")).toBeNull();
      expect(sanitizeNextPath("/login?next=/admin")).toBeNull();
      expect(sanitizeNextPath("/activate?token=abc")).toBeNull();
      expect(sanitizeNextPath("/api/bootstrap")).toBeNull();
    });
  });

  describe("buildLoginUrl", () => {
    it("returns bare /login when next is missing, root, or unsafe", () => {
      expect(buildLoginUrl()).toBe(LOGIN_PATH);
      expect(buildLoginUrl("/")).toBe(LOGIN_PATH);
      expect(buildLoginUrl("https://evil.example")).toBe(LOGIN_PATH);
    });

    it("encodes valid next destination", () => {
      expect(buildLoginUrl("/admin/permissions")).toBe(
        "/login?next=%2Fadmin%2Fpermissions"
      );
    });
  });

  describe("resolvePostLoginDestination", () => {
    it("normalizes /admin to /admin/dashboard for admins", () => {
      expect(resolvePostLoginDestination("admin", "/admin")).toBe(
        ADMIN_HOME_PATH
      );
      expect(resolvePostLoginDestination("admin", "/admin?tab=1")).toBe(
        ADMIN_HOME_PATH
      );
      expect(resolvePostLoginDestination("admin", "/admin/permissions")).toBe(
        "/admin/permissions"
      );
    });

    it("prevents admins from landing on member routes via ?next=", () => {
      expect(resolvePostLoginDestination("admin", "/dashboard")).toBe(
        ADMIN_HOME_PATH
      );
      expect(resolvePostLoginDestination("admin", null)).toBe(ADMIN_HOME_PATH);
    });

    it("prevents members from landing on admin routes via ?next=", () => {
      expect(resolvePostLoginDestination("member", "/admin/permissions")).toBe(
        MEMBER_HOME_PATH
      );
      expect(resolvePostLoginDestination("member", "/admin")).toBe(
        MEMBER_HOME_PATH
      );
      expect(resolvePostLoginDestination("member", "/permissions")).toBe(
        "/permissions"
      );
    });
  });

  describe("hasSessionCookie", () => {
    it("detects standard and __Secure Better Auth cookies", () => {
      expect(hasSessionCookie(() => undefined)).toBe(false);
      expect(
        hasSessionCookie((name) =>
          name === "better-auth.session_token" ? "tok" : undefined
        )
      ).toBe(true);
      expect(
        hasSessionCookie((name) =>
          name === "__Secure-better-auth.session_token" ? "tok" : undefined
        )
      ).toBe(true);
    });
  });
});
