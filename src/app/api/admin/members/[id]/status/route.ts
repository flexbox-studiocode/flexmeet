import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { memberProfiles, session, user } from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import type { UserAccount } from "@/lib/types";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { logAudit } from "@/server/audit";
import { assertNotSelf, loadManageableMember } from "@/server/members";

const schema = z.object({
  status: z.enum(["active", "suspended"]),
});

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;
    const { status } = await readJson(request, schema);

    // Guard murni tanpa baca DB: admin tidak boleh menanggalkan (atau
    // mengaktifkan kembali) hak aksesnya sendiri, apa pun statusnya.
    assertNotSelf(actor, id);
    const target = await loadManageableMember(getDb(), id);
    if (target.accountStatus === "archived") {
      throw Errors.conflict(
        "ARCHIVED_MEMBERSHIP",
        "Keanggotaan sudah diarsipkan. Pulihkan dari arsip terlebih dahulu."
      );
    }

    const db = getDb();

    const now = new Date();
    const suspended = status === "suspended";

    const profile = await db.transaction(async (tx) => {
      await tx
        .update(memberProfiles)
        .set({ accountStatus: status, updatedAt: now })
        .where(eq(memberProfiles.userId, id));

      await tx
        .update(user)
        .set({
          banned: suspended,
          banReason: suspended ? "Ditangguhkan oleh admin." : null,
          banExpires: null,
          // Reactivating a membership verifies the account so it can sign in.
          ...(suspended ? {} : { emailVerified: true }),
          updatedAt: now,
        })
        .where(eq(user.id, id));

      if (suspended) {
        // Force the member out of any active session.
        await tx.delete(session).where(eq(session.userId, id));
      }

      const [updatedProfile] = await tx
        .select()
        .from(memberProfiles)
        .where(eq(memberProfiles.userId, id))
        .limit(1);
      return updatedProfile;
    });

    await logAudit({
      actorId: actor.userId,
      action: suspended ? "member.suspended" : "member.reactivated",
      entityType: "member",
      entityId: id,
      targetUserName: target.name,
      reason: suspended
        ? "Akun ditangguhkan oleh admin."
        : "Akun diaktifkan kembali oleh admin.",
    });

    const account: UserAccount = {
      id: target.id,
      name: target.name,
      email: target.email,
      role: target.role === "admin" ? "admin" : "member",
      memberCode: profile?.memberCode ?? null,
      accountStatus: profile?.accountStatus ?? status,
      initials: getInitials(target.name),
      avatarUrl: profile?.avatarPath ? `/api/members/${target.id}/avatar` : null,
      createdAt: target.createdAt.toISOString(),
      updatedAt: now.toISOString(),
      archivedAt: profile?.archivedAt ? profile.archivedAt.toISOString() : null,
    };

    return NextResponse.json(account);
  } catch (err) {
    return errorResponse(err);
  }
}
