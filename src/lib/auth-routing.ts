export const ADMIN_HOME_PATH = "/admin/dashboard";
export const MEMBER_HOME_PATH = "/dashboard";
export const LOGIN_PATH = "/login";

export const SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
] as const;

const MEMBER_ROUTE_PREFIXES = [
  "/dashboard",
  "/scan",
  "/token",
  "/attendance",
  "/streak",
  "/permissions",
  "/checkin",
  "/profile",
] as const;

/** Returns true for `/admin` and any route under `/admin/`. */
export function isAdminRoute(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

/** Returns true for member workspace routes (exact or nested). */
export function isMemberRoute(pathname: string): boolean {
  return MEMBER_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Validates and normalizes an internal redirect target (`?next=`).
 * Rejects protocol-relative URLs, external origins, backslashes, control
 * characters, auth entry routes (`/login`, `/activate`), and `/api/*` routes.
 */
export function sanitizeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\")) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "http://flexmeet.local");
  } catch {
    return null;
  }

  if (parsed.origin !== "http://flexmeet.local") return null;

  const { pathname, search } = parsed;
  if (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/activate" ||
    pathname.startsWith("/activate/") ||
    pathname === "/api" ||
    pathname.startsWith("/api/")
  ) {
    return null;
  }

  return `${pathname}${search}`;
}

/** Builds `/login` with an optional sanitized `?next=` parameter. */
export function buildLoginUrl(nextPath?: string | null): string {
  const safe = sanitizeNextPath(nextPath);
  if (!safe || safe === "/") return LOGIN_PATH;
  return `${LOGIN_PATH}?next=${encodeURIComponent(safe)}`;
}

/** Resolves the post-login landing path based on the authenticated user's role. */
export function resolvePostLoginDestination(
  role: "admin" | "member",
  nextPath?: string | null
): string {
  const safe = sanitizeNextPath(nextPath);

  if (role === "admin") {
    if (safe === "/admin" || safe?.startsWith("/admin?")) {
      return ADMIN_HOME_PATH;
    }
    if (safe && safe.startsWith("/admin/")) {
      return safe;
    }
    return ADMIN_HOME_PATH;
  }

  if (safe && !isAdminRoute(safe.split("?")[0])) {
    return safe;
  }
  return MEMBER_HOME_PATH;
}

/** Checks whether a Better Auth session cookie is present (optimistic pre-check). */
export function hasSessionCookie(
  getCookie: (name: string) => string | undefined
): boolean {
  return SESSION_COOKIE_NAMES.some((name) => Boolean(getCookie(name)?.trim()));
}
