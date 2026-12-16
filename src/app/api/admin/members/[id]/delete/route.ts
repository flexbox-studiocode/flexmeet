import "server-only";
import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { requireAdmin, errorResponse, Errors } from "@/server/http";
import { logAudit } from "@/server/audit";
import {
  assertNotSelf,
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

    const target = await loadManageableMember(getDb(), id);
    assertNotSelf(actor, id);

    const db = getDb();
    const counts = await memberHistoryCounts(db, id);

    // Aturan penghapusan: akun tanpa histori bisnis boleh di-hard delete.
    // Akun yang sudah memiliki attendance, leave request, atau histori
    // wajib hadir diarsipkan, bukan dihapus.
    if (
      counts.attendance > 0 ||
      counts.leave > 0 ||
      counts.participants > 0
    ) {
      return NextResponse.json(
        {
          code: "MEMBER_HAS_HISTORY",
          message: "Anggota sudah memiliki histori kehadiran, izin, atau keanggiatan pertemuan dan tidak dapat dihapus.",
          hardDeleteAllowed: false,
          suggestArchive: true,
        },
        { status: 409 }
      );
    }

    // Sesi dan kredensial ikut dibersihkan secara transaksional.
    await db.transaction(async (tx) => {
      await tx.delete(user).where(eq(user.id, id));
    });

    // Audit log selalu dipertahankan: referensi ke `user.id` berubah menjadi
    // null (SET NULL), baris audit tetap ada.
    await logAudit({
      actorId: actor.userId,
      action: "member.deleted",
      entityType: "member",
      entityId: id,
      targetUserName: target.name,
      reason: `Admin telah menghapus anggota ${target.name} tanpa histori bisnis: ${JSON.stringify(counts)}.`, 
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
