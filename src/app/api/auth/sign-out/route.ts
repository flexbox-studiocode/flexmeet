import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { tabCredentialHeaders } from "@/server/http";

export async function POST(request: Request): Promise<Response> {
  const requestHeaders = tabCredentialHeaders(request.headers);

  try {
    const { headers: responseHeaders } = await auth.api.signOut({
      headers: requestHeaders,
      returnHeaders: true,
    });

    // The revocation is scoped to the tab bearer credential. Suppress Better
    // Auth's shared-cookie deletion headers so other tabs keep their sessions.
    // The empty response preserves the existing API client contract.
    void responseHeaders;
    return new NextResponse(null, { status: 200 });
  } catch (err) {
    console.error(
      "[flexmeet] sign-out error:",
      err instanceof Error ? err.message : err
    );
    // Do not clear shared origin cookies: doing so signs every tab out. Keep
    // this tab's token client-side; caller clears it only after a successful
    // response, so a failed revocation remains visible and retryable.
    return NextResponse.json(
      { code: "SIGN_OUT_FAILED", message: "Sesi tidak dapat diakhiri. Coba lagi." },
      { status: 500 }
    );
  }
}
