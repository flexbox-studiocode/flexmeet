import "server-only";
import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { user, memberProfiles } from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import type { UserAccount } from "@/lib/types";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { logAudit } from "@/server/audit";
import { assertMemberCodeAvailable, loadManageableMember } from "@/server/members";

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
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;
    const dto = await readJson(request, schema);

    const db = getDb();
    const target = await loadManageableMember(db, id);

    const email = dto.email.toLowerCase();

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

    const hasMemberCode = dto.memberCode !== undefined;
    const trimmedCode = hasMemberCode ? dto.memberCode?.trim() || null : undefined;

    try {
      await db.transaction(async (tx) => {
        if (hasMemberCode) {
          // Same advisory lock as creation: serialize member-code edits.
          await assertMemberCodeAvailable(tx, trimmedCode ?? null, id);
        }
        await tx
          .update(user)
          .set({ name: dto.name, email, updatedAt: new Date() })
          .where(eq(user.id, id));
        if (hasMemberCode) {
          await tx
            .update(memberProfiles)
            .set({ memberCode: trimmedCode ?? null, updatedAt: new Date() })
            .where(eq(memberProfiles.userId, id));
        }
      });
    } catch (err) {
      const code =
        (err as { code?: string; cause?: { code?: string } })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;
      if (code === "23505") {
        return NextResponse.json(
          { code: "EMAIL_TAKEN", message: "Email atau kode anggota tersebut sudah terdaftar pada akun lain." },
          { status: 409 }
        );
      }
      throw err;
    }

    await logAudit({
      actorId: actor.userId,
      action: "member.updated",
      entityType: "member",
      entityId: id,
      targetUserName: dto.name,
      reason: `Admin telah mengubah data anggota ${dto.name}.`,
    });

    const [updated] = await db.select().from(user).where(eq(user.id, id)).limit(1);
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
      accountStatus: profile?.accountStatus ?? target.accountStatus,
      initials: getInitials(updated.name),
      avatarUrl: profile?.avatarPath ? `/api/members/${updated.id}/avatar` : null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
      archivedAt: profile?.archivedAt ? profile.archivedAt.toISOString() : null,
    };

    return NextResponse.json(account);
  } catch (err) {
    return errorResponse(err);
  }
}
