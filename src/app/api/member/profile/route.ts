import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { getActor } from "@/server/http";
import { getInitials } from "@/lib/format";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
});

export async function PATCH(request: Request): Promise<Response> {
  try {
    const actor = await getActor(request);
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Data tidak valid." },
        { status: 422 }
      );
    }

    const db = getDb();
    const { name, email } = parsed.data;

    // Check email uniqueness (other user)
    const existing = await db.select().from(user).where(eq(user.email, email)).limit(1);
    if (existing.length > 0 && existing[0].id !== actor.userId) {
      return NextResponse.json(
        { code: "EMAIL_TAKEN", message: "Email tersebut sudah terdaftar pada akun lain." },
        { status: 409 }
      );
    }

    await db
      .update(user)
      .set({ name, email, updatedAt: new Date() })
      .where(eq(user.id, actor.userId));

    const [updated] = await db.select().from(user).where(eq(user.id, actor.userId));

    return NextResponse.json({
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: actor.role,
      memberCode: actor.memberCode,
      accountStatus: actor.accountStatus,
      initials: getInitials(updated.name),
      avatarUrl: null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (err) {
    console.error("[flexmeet] profile update error:", err);
    return NextResponse.json(
      { code: "INTERNAL_ERROR", message: "Terjadi kesalahan pada server." },
      { status: 500 }
    );
  }
}
