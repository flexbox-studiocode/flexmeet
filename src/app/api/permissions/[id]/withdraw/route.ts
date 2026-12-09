import "server-only";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { leaveRequests } from "@/lib/db/schema";
import { getActor, errorResponse, Errors } from "@/server/http";
import { buildLeaves } from "@/server/serialize";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await getActor(request);
    const { id } = await ctx.params;
    const db = getDb();

    const [row] = await db
      .select()
      .from(leaveRequests)
      .where(and(eq(leaveRequests.id, id), eq(leaveRequests.userId, actor.userId)))
      .limit(1);
    if (!row) throw Errors.notFound("Pengajuan izin tidak ditemukan.");
    if (row.status !== "pending") {
      throw Errors.conflict("NOT_PENDING", "Hanya pengajuan yang menunggu yang dapat dibatalkan.");
    }

    await db
      .update(leaveRequests)
      .set({ status: "withdrawn", updatedAt: new Date() })
      .where(eq(leaveRequests.id, id));

    const [updated] = await db.select().from(leaveRequests).where(eq(leaveRequests.id, id));
    return NextResponse.json(buildLeaves([updated], new Map())[0]);
  } catch (err) {
    return errorResponse(err);
  }
}
