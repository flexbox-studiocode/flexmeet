import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import { forwardAuthHeaders } from "@/server/http";
import type { AuthSession } from "@/lib/types";
import { issuedSession } from "../../issued-session";

export async function POST(): Promise<Response> {
  if (process.env.ALLOW_DEMO_LOGIN !== "true" || process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { code: "NOT_AVAILABLE", message: "Demo login tidak tersedia." },
      { status: 404 }
    );
  }

  const password = process.env.DEMO_ADMIN_PASSWORD;
  if (!password) {
    return NextResponse.json(
      { code: "NOT_AVAILABLE", message: "Kredensial demo belum dikonfigurasi." },
      { status: 404 }
    );
  }

  const db = getDb();
  const [admin] = await db.select().from(user).where(eq(user.role, "admin")).limit(1);
  if (!admin) {
    return NextResponse.json(
      { code: "NOT_FOUND", message: "Akun admin demo belum dibuat." },
      { status: 404 }
    );
  }

  try {
    const { headers } = await auth.api.signInEmail({
      body: { email: admin.email, password },
      returnHeaders: true,
    });
    const session = await issuedSession(headers);

    const payload: AuthSession = {
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: "admin",
        memberCode: null,
        accountStatus: "active",
        initials: getInitials(admin.name),
        avatarUrl: null,
        createdAt: admin.createdAt.toISOString(),
        updatedAt: admin.updatedAt.toISOString(),
        archivedAt: null,
      },
      authenticatedAt: session?.session
        ? new Date(session.session.createdAt).toISOString()
        : new Date().toISOString(),
    };

    const res = NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
    forwardAuthHeaders(headers, res);
    return res;
  } catch (err) {
    console.error("[flexmeet] demo admin login failed:", err);
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Login demo admin gagal." },
      { status: 401 }
    );
  }
}
