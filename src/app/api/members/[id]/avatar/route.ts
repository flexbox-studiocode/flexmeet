import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { memberProfiles } from "@/lib/db/schema";
import { getActor, errorResponse, Errors } from "@/server/http";
import { readEvidence } from "@/server/evidence";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await getActor(request);
    const { id } = await ctx.params;

    // Admin boleh membaca avatar siapa pun; anggota hanya avatarnya sendiri.
    if (actor.role !== "admin" && actor.userId !== id) {
      throw Errors.forbidden("Akses ditolak.");
    }

    const db = getDb();
    const [profile] = await db
      .select()
      .from(memberProfiles)
      .where(eq(memberProfiles.userId, id))
      .limit(1);
    if (!profile?.avatarPath) throw Errors.notFound("Foto avatar tidak ditemukan.");

    let stored: { buffer: Buffer; mimeType: string };
    try {
      stored = await readEvidence(profile.avatarPath);
    } catch {
      // Berkas hilang/rusak: jangan bocorkan detail penyimpanan.
      throw Errors.notFound("Foto avatar tidak ditemukan.");
    }

    return new NextResponse(new Uint8Array(stored.buffer), {
      status: 200,
      headers: {
        "Content-Type": stored.mimeType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
