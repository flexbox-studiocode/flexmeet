import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { user, memberProfiles, session, accountActivationTokens } from "@/lib/db/schema";
import { getInitials } from "@/lib/format";
import type { UserAccount } from "@/lib/types";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { logAudit } from "@/server/audit";
import { loadManageableMember } from "@/server/members";

const schema = z.object({
  archived: z.boolean(),
  reason: z.string().trim().min(1, "Alasan wajib diisi.").max(500).optional(),
});

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;
    const dto = await readJson(request, schema);

    const db = getDb();
    const target = await loadManageableMember(db, id);
    const now = new Date();

    if (dto.archived) {
      await db.transaction(async (tx) => {
        await tx
          .update(memberProfiles)
          .set({
            accountStatus: "archived",
            archivedAt: now,
            archivedBy: actor.userId,
            updatedAt: now,
          })
          .where(eq(memberProfiles.userId, id));
        await tx
          .update(user)
          .set({
            banned: true,
            banReason: dto.reason ?? "Keanggotaan diarsipkan oleh admin.",
            updatedAt: now,
          })
          .where(eq(user.id, id));
        // Revoke every live session and any outstanding activation token.
        await tx.delete(session).where(eq(session.userId, id));
        await tx
          .delete(accountActivationTokens)
          .where(eq(accountActivationTokens.userId, id));
      });

      await logAudit({
        actorId: actor.userId,
        action: "member.archived",
        entityType: "member",
        entityId: id,
        targetUserName: target.name,
        reason: dto.reason ?? "Admin menetapkan akun diarsipkan.",
      });
    } else {
      if (target.accountStatus !== "archived") {
        // Nothing to restore — keep the response idempotent.
      } else {
        await db.transaction(async (tx) => {
          await tx
            .update(memberProfiles)
            .set({
              accountStatus: "active",
              archivedAt: null,
              archivedBy: null,
              updatedAt: now,
            })
            .where(eq(memberProfiles.userId, id));
          await tx
            .update(user)
            .set({
              banned: false,
              banReason: null,
              emailVerified: true,
              updatedAt: now,
            })
            .where(eq(user.id, id));
          // Old sessions are never restored; the member must sign in again.
          await tx.delete(session).where(eq(session.userId, id));
        });

        await logAudit({
          actorId: actor.userId,
          action: "member.unarchived",
          entityType: "member",
          entityId: id,
          targetUserName: target.name,
          reason: dto.reason ?? "Admin memulihkan keanggotaan dari arsip.",
        });
      }
    }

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
