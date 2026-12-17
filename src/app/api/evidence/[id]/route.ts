import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { leaveRequests } from "@/lib/db/schema";
import { getActor, errorResponse, Errors } from "@/server/http";
import { readEvidence } from "@/server/evidence";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeDownloadName(name: string | null | undefined): string {
  const cleaned = (name ?? "bukti")
    .replace(/[\r\n"\\]/g, "")
    .replace(/[^\x20-\x7e]/g, "_")
    .trim();
  return cleaned || "bukti";
}

export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await getActor(request);
    const { id } = await ctx.params;
    if (!UUID_RE.test(id)) throw Errors.notFound("Bukti tidak ditemukan.");
    const db = getDb();

    const [leave] = await db
      .select()
      .from(leaveRequests)
      .where(eq(leaveRequests.id, id))
      .limit(1);
    if (!leave) throw Errors.notFound("Bukti tidak ditemukan.");

    // Owner or admin only.
    if (actor.role !== "admin" && leave.userId !== actor.userId) {
      throw Errors.forbidden("Akses ditolak.");
    }
    if (!leave.evidencePath) throw Errors.notFound("Bukti tidak ditemukan.");

    let stored: { buffer: Buffer; mimeType: string };
    try {
      stored = await readEvidence(leave.evidencePath);
    } catch {
      throw Errors.notFound("Bukti tidak ditemukan.");
    }

    return new NextResponse(new Uint8Array(stored.buffer), {
      status: 200,
      headers: {
        "Content-Type": stored.mimeType,
        "Content-Disposition": `inline; filename="${sanitizeDownloadName(leave.evidenceName)}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
