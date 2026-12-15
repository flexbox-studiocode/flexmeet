import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_HOME_PATH,
  buildLoginUrl,
  hasSessionCookie,
} from "@/lib/auth-routing";

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/dashboard/:path*",
    "/scan/:path*",
    "/token/:path*",
    "/attendance/:path*",
    "/streak/:path*",
    "/permissions/:path*",
    "/checkin/:path*",
    "/profile/:path*",
  ],
};

/**
 * Optimistic pre-check for protected routes in HTTP mode.
 * Full session validation and RBAC are enforced by server APIs and shells.
 */
export function middleware(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_USE_MOCK_API !== "false") {
    return NextResponse.next();
  }

  const hasCookie = hasSessionCookie(
    (name) => request.cookies.get(name)?.value
  );
  if (!hasCookie) {
    const target =
      request.nextUrl.pathname === "/admin"
        ? ADMIN_HOME_PATH
        : `${request.nextUrl.pathname}${request.nextUrl.search}`;
    return NextResponse.redirect(new URL(buildLoginUrl(target), request.url));
  }

  return NextResponse.next();
}
