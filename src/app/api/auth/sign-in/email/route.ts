import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { memberProfiles } from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import type { AuthSession } from "@/lib/types";
import { cookieHeaderFromSetCookie, forwardAuthHeaders } from "@/server/http";
import { clientIp, rateLimit } from "@/server/rate-limit";

const schema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export async function POST(request: Request): Promise<Response> {
  if (!rateLimit(`signin:${clientIp(request)}`, 10, 60_000)) {
    return NextResponse.json(
      {
        code: "RATE_LIMITED",
        message: "Terlalu banyak percobaan masuk. Coba lagi sebentar lagi.",
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", message: "Body JSON tidak valid." },
      { status: 422 }
    );
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Data tidak valid.",
      },
      { status: 422 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const db = getDb();

  // Do NOT disclose account status before verifying the password. A banned or
  // suspended account must still respond with the same invalid-credentials
  // error so sign-in cannot be used to enumerate registered emails.
  try {
    const { headers: responseHeaders } = await auth.api.signInEmail({
      body: { email, password: parsed.data.password },
      returnHeaders: true,
    });

    const session = await auth.api.getSession({
      headers: cookieHeaderFromSetCookie(responseHeaders),
    });
    if (!session?.user) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", message: "Email atau kata sandi tidak valid." },
        { status: 401 }
      );
    }

    const [profile] = await db
      .select()
      .from(memberProfiles)
      .where(eq(memberProfiles.userId, session.user.id))
      .limit(1);

    const role = session.user.role === "admin" ? "admin" : "member";

    // Now that credentials are proven valid, surface the suspension/activation
    // state. Revoke the session we just created so a blocked account cannot be
    // used by reusing the cookie directly.
    if (profile?.accountStatus === "archived") {
      try {
        await auth.api.signOut({ headers: cookieHeaderFromSetCookie(responseHeaders) });
      } catch {
        // best-effort
      }
      return NextResponse.json(
        {
          code: "ACCOUNT_ARCHIVED",
          message: "Keanggotaan akun ini sudah diarsipkan. Hubungi admin FlexBox.",
        },
        { status: 403 }
      );
    }

    if (session.user.banned || profile?.accountStatus === "suspended") {
      try {
        await auth.api.signOut({ headers: cookieHeaderFromSetCookie(responseHeaders) });
      } catch {
        // best-effort
      }
      return NextResponse.json(
        {
          code: "SUSPENDED",
          message:
            "Akun kamu sedang ditangguhkan. Hubungi admin FlexBox untuk mengaktifkan kembali.",
        },
        { status: 403 }
      );
    }

    if (role !== "admin" && profile?.accountStatus === "invited") {
      try {
        await auth.api.signOut({ headers: cookieHeaderFromSetCookie(responseHeaders) });
      } catch {
        // best-effort
      }
      return NextResponse.json(
        {
          code: "ACCOUNT_NOT_ACTIVE",
          message:
            "Akun belum diaktifkan. Gunakan tautan aktivasi dari admin terlebih dahulu.",
        },
        { status: 403 }
      );
    }

    const payload: AuthSession = {
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        role,
        memberCode: profile?.memberCode ?? null,
        accountStatus: profile?.accountStatus ?? "active",
        initials: getInitials(session.user.name),
        avatarUrl: profile?.avatarPath ? `/api/members/${session.user.id}/avatar` : null,
        createdAt: new Date(session.user.createdAt).toISOString(),
        updatedAt: new Date(session.user.updatedAt).toISOString(),
        archivedAt: profile?.archivedAt ? profile.archivedAt.toISOString() : null,
      },
      authenticatedAt: new Date(session.session.createdAt).toISOString(),
    };

    const res = NextResponse.json(payload);
    forwardAuthHeaders(responseHeaders, res);
    return res;
  } catch (err) {
    console.warn(
      "[flexmeet] sign-in failed:",
      err instanceof Error ? `${err.name}: ${err.message}` : String(err),
      err instanceof Error && err.cause ? `cause=${String(err.cause)}` : ""
    );
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Email atau kata sandi tidak valid." },
      { status: 401 }
    );
  }
}
