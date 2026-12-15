import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

export async function POST(): Promise<Response> {
  const requestHeaders = await headers();
  const isSecure =
    requestHeaders.get("x-forwarded-proto") === "https" ||
    process.env.NODE_ENV === "production";

  try {
    const { headers: responseHeaders } = await auth.api.signOut({
      headers: requestHeaders,
      returnHeaders: true,
    });

    // A successful sign-out has an empty body (HTTP 200, no JSON). The client
    // `apiRequest` treats an empty success body as `undefined` — see
    // src/lib/api/client.ts. Do NOT add a body here without updating callers.
    const res = new NextResponse(null, { status: 200 });
    for (const cookie of responseHeaders.getSetCookie()) {
      res.headers.append("set-cookie", cookie);
    }
    return res;
  } catch (err) {
    console.error(
      "[flexmeet] sign-out error:",
      err instanceof Error ? err.message : err
    );
    // Logout must remain safe if the backend session revoke fails. We cannot
    // claim the session was revoked server-side, so we clear the Better Auth
    // session cookie locally and tell the client to continue. If the cookie
    // was not cleared the user would appear "logged in" after a refresh.
    // `__Secure-` cookies require the Secure attribute over HTTPS or the
    // browser silently ignores the deletion.
    const secureSuffix = isSecure ? "; Secure" : "";
    const res = new NextResponse(null, { status: 200 });
    const expired = [
      "better-auth.session_token",
      "__Secure-better-auth.session_token",
      "better-auth.session_data",
      "__Secure-better-auth.session_data",
    ];
    for (const name of expired) {
      res.headers.append(
        "set-cookie",
        `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax${secureSuffix}`
      );
    }
    return res;
  }
}
