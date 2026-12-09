import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

export async function POST(): Promise<Response> {
  try {
    const requestHeaders = await headers();
    const { headers: responseHeaders } = await auth.api.signOut({
      headers: requestHeaders,
      returnHeaders: true,
    });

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
    // Logout must always succeed from the client's perspective.
    return new NextResponse(null, { status: 200 });
  }
}
