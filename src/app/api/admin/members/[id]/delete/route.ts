import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { memberProfiles, user } from "@/lib/db/schema";
import { requireAdmin, errorResponse } from "@/server/http";
import { logAudit } from "@/server/audit";
import { deleteEvidence } from "@/server/evidence";
import {
  assertNotSelf,
  hasBusinessHistory,
  loadManageableMember,
  memberHistoryCounts,
} from "@/server/members";

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;

    const db = getDb();
    assertNotSelf(actor, id);

    // Serialize history checks + deletion inside one transaction with row lock
    // on the user row so concurrent check-in/leave/roster writes cannot race.
    const outcome = await db.transaction(async (tx) => {
      const target = await loadManageableMember(tx, id);
      const [profile] = await tx
        .select({ avatarPath: memberProfiles.avatarPath })
        .from(memberProfiles)
        .where(eq(memberProfiles.userId, id))
        .for("update")
        .limit(1);

      const counts = await memberHistoryCounts(tx, id);
      if (hasBusinessHistory(counts)) {
        return { blocked: true as const, counts, target, avatarPath: null };
      }

      await tx.delete(user).where(eq(user.id, id));
      return {
        blocked: false as const,
        counts,
        target,
        avatarPath: profile?.avatarPath ?? null,
      };
    });

    if (outcome.blocked) {
      return NextResponse.json(
        {
          code: "MEMBER_HAS_HISTORY",
          message:
            "Anggota sudah memiliki histori kehadiran, izin, atau keanggotaan pertemuan dan tidak dapat dihapus.",
          hardDeleteAllowed: false,
          suggestArchive: true,
        },
        { status: 409 }
      );
    }

    if (outcome.avatarPath) {
      await deleteEvidence(outcome.avatarPath).catch(() => {});
    }

    await logAudit({
      actorId: actor.userId,
      action: "member.deleted",
      entityType: "member",
      entityId: id,
      targetUserName: outcome.target.name,
      reason: `Admin telah menghapus anggota ${outcome.target.name} tanpa histori bisnis: ${JSON.stringify(outcome.counts)}.`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
