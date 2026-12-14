import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { memberProfiles, user } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { deleteEvidence, saveEvidenceFromDataUrl } from "@/server/evidence";
import { logAudit } from "@/server/audit";

const schema = z.object({
  // Data URL base64 dari FileReader; validasi MIME/magic/ukuran dilakukan
  // oleh `saveEvidenceFromDataUrl`.
  dataUrl: z.string().min(32, "Foto tidak boleh kosong."),
});

export async function PUT(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;
    const { dataUrl } = await readJson(request, schema);
    const db = getDb();

    const [target] = await db
      .select()
      .from(user)
      .where(eq(user.id, id))
      .limit(1);
    if (!target) throw Errors.notFound("Anggota tidak ditemukan.");

    const [profile] = await db
      .select()
      .from(memberProfiles)
      .where(eq(memberProfiles.userId, id))
      .limit(1);
    if (!profile) throw Errors.notFound("Profil anggota tidak ditemukan.");

    // Validasi MIME, magic bytes, dan batas 5 MB ada di helper bersama.
    const stored = await saveEvidenceFromDataUrl(dataUrl);
    if (!stored) throw Errors.validation("Foto tidak boleh kosong.");

    const previousPath = profile.avatarPath;

    await db
      .update(memberProfiles)
      .set({ avatarPath: stored.storedName, updatedAt: new Date() })
      .where(eq(memberProfiles.userId, id));

    // Berkas lama dihapus setelah berkas baru tersimpan dan DB terbarui.
    if (previousPath && previousPath !== stored.storedName) {
      try {
        await deleteEvidence(previousPath);
      } catch (err) {
        console.error(
          "[flexmeet] gagal menghapus avatar lama:",
          err instanceof Error ? err.message : err
        );
      }
    }

    await logAudit({
      actorId: actor.userId,
      action: "member.avatar_updated",
      entityType: "member",
      entityId: id,
      targetUserName: target.name,
      reason: "Foto avatar anggota diperbarui oleh admin.",
    });

    return NextResponse.json({ avatarUrl: `/api/members/${id}/avatar` });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;
    const db = getDb();

    const [target] = await db
      .select()
      .from(user)
      .where(eq(user.id, id))
      .limit(1);
    if (!target) throw Errors.notFound("Anggota tidak ditemukan.");

    const [profile] = await db
      .select()
      .from(memberProfiles)
      .where(eq(memberProfiles.userId, id))
      .limit(1);
    if (!profile) throw Errors.notFound("Profil anggota tidak ditemukan.");

    const previousPath = profile.avatarPath;

    await db
      .update(memberProfiles)
      .set({ avatarPath: null, updatedAt: new Date() })
      .where(eq(memberProfiles.userId, id));

    // Penghapusan berkas bersifat best-effort: baris DB tetap bersih walau
    // berkas sudah tidak ada.
    if (previousPath) {
      try {
        await deleteEvidence(previousPath);
      } catch (err) {
        console.error(
          "[flexmeet] gagal menghapus avatar:",
          err instanceof Error ? err.message : err
        );
      }
    }

    await logAudit({
      actorId: actor.userId,
      action: "member.avatar_updated",
      entityType: "member",
      entityId: id,
      targetUserName: target.name,
      reason: "Foto avatar anggota dihapus oleh admin.",
    });

    return NextResponse.json({ avatarUrl: null });
  } catch (err) {
    return errorResponse(err);
  }
}
