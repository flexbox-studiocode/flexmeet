import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { memberProfiles, user } from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import { cookieHeaderFromSetCookie } from "@/server/http";
import type { AuthSession } from "@/lib/types";

export async function POST(): Promise<Response> {
  if (process.env.ALLOW_DEMO_LOGIN !== "true" || process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { code: "NOT_AVAILABLE", message: "Demo login tidak tersedia." },
      { status: 404 }
    );
  }

  const password = process.env.DEMO_MEMBER_PASSWORD;
  if (!password) {
    return NextResponse.json(
      { code: "NOT_AVAILABLE", message: "Kredensial demo belum dikonfigurasi." },
      { status: 404 }
    );
  }

  const db = getDb();
  const [member] = await db
    .select({ u: user, p: memberProfiles })
    .from(user)
    .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
    .where(eq(user.role, "member"))
    .limit(1);

  if (!member || member.p?.accountStatus !== "active") {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "Akun anggota demo belum aktif." },
      { status: 404 }
    );
  }

  try {
    const { headers } = await auth.api.signInEmail({
      body: { email: member.u.email, password },
      returnHeaders: true,
    });
    const session = await auth.api.getSession({ headers: cookieHeaderFromSetCookie(headers) });

    const payload: AuthSession = {
      user: {
        id: member.u.id,
        name: member.u.name,
        email: member.u.email,
        role: "member",
        memberCode: member.p.memberCode ?? null,
        accountStatus: "active",
        initials: getInitials(member.u.name),
        avatarUrl: member.p.avatarPath ? `/api/members/${member.u.id}/avatar` : null,
        createdAt: member.u.createdAt.toISOString(),
        updatedAt: member.u.updatedAt.toISOString(),
      },
      authenticatedAt: session?.session
        ? new Date(session.session.createdAt).toISOString()
        : new Date().toISOString(),
    };

    const res = NextResponse.json(payload);
    for (const cookie of headers.getSetCookie()) {
      res.headers.append("set-cookie", cookie);
    }
    return res;
  } catch (err) {
    console.error("[flexmeet] demo member login failed:", err);
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Login demo anggota gagal." },
      { status: 401 }
    );
  }
}
