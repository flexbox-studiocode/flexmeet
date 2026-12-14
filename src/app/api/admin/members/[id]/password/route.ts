import "server-only";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "@/lib/db";
import { account, session, user } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { logAudit } from "@/server/audit";

// Body hanya memuat kata sandi baru (tanpa kata sandi lama: admin yang
// mereset). Aturan panjang mengikuti `changePasswordSchema`.
const schema = z.object({
  password: z.string().min(8, "Kata sandi baru minimal 8 karakter.").max(128),
});

/**
 * `POST /api/admin/members/[id]/password` — admin mereset kata sandi anggota.
 *
 * Hash lama ditimpa dan seluruh sesi target dicabut. Kata sandi baru (atau
 * hash-nya) tidak pernah dikembalikan; respons hanya `{ ok: true }`.
 */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;
    const dto = await readJson(request, schema);
    const db = getDb();

    const [target] = await db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(eq(user.id, id))
      .limit(1);
    if (!target) throw Errors.notFound("Anggota tidak ditemukan.");

    const [credential] = await db
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, id), eq(account.providerId, "credential")))
      .limit(1);
    if (!credential) {
      throw Errors.notFound("Kredensial anggota tidak ditemukan.");
    }

    const passwordHash = await hashPassword(dto.password);

    await db.transaction(async (tx) => {
      await tx
        .update(account)
        .set({ password: passwordHash })
        .where(eq(account.id, credential.id));
      // Paksa anggota keluar dari semua sesi agar login ulang dengan sandi baru.
      await tx.delete(session).where(eq(session.userId, id));
    });

    await logAudit({
      actorId: actor.userId,
      action: "member.password_reset",
      entityType: "member",
      entityId: id,
      targetUserName: target.name,
      reason: "Admin telah mereset kata sandi",
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
