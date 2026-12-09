import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { leaveRequests } from "@/lib/db/schema";
import { getActor, errorResponse, Errors } from "@/server/http";
import { readEvidence } from "@/server/evidence";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await getActor(request);
    const { id } = await ctx.params;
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

    const { buffer, mimeType } = await readEvidence(leave.evidencePath);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `inline; filename="${(leave.evidenceName ?? "bukti").replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
