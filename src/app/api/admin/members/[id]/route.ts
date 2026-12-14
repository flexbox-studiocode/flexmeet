import "server-only";
import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { memberProfiles, user } from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import type { UserAccount } from "@/lib/types";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";

const schema = z.object({
  name: z.string().trim().min(2, "Nama lengkap wajib diisi.").max(120),
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  memberCode: z.string().trim().max(24).optional(),
});

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    await requireAdmin(request);
    const { id } = await ctx.params;
    const dto = await readJson(request, schema);
    const email = dto.email.toLowerCase();
    const db = getDb();

    const [target] = await db.select().from(user).where(eq(user.id, id)).limit(1);
    if (!target) throw Errors.notFound("Anggota tidak ditemukan.");

    const [dupe] = await db
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.email, email), ne(user.id, id)))
      .limit(1);
    if (dupe) {
      return NextResponse.json(
        { code: "EMAIL_TAKEN", message: "Email tersebut sudah terdaftar pada akun lain." },
        { status: 409 }
      );
    }

    await db
      .update(user)
      .set({ name: dto.name, email, updatedAt: new Date() })
      .where(eq(user.id, id));

    await db
      .update(memberProfiles)
      .set({ memberCode: dto.memberCode?.trim() || null, updatedAt: new Date() })
      .where(eq(memberProfiles.userId, id));

    const [updated] = await db.select().from(user).where(eq(user.id, id));
    const [profile] = await db
      .select()
      .from(memberProfiles)
      .where(eq(memberProfiles.userId, id))
      .limit(1);

    const account: UserAccount = {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role === "admin" ? "admin" : "member",
      memberCode: profile?.memberCode ?? null,
      accountStatus: profile?.accountStatus ?? "active",
      initials: getInitials(updated.name),
      avatarUrl: profile?.avatarPath ? `/api/members/${updated.id}/avatar` : null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };

    return NextResponse.json(account);
  } catch (err) {
    return errorResponse(err);
  }
}
