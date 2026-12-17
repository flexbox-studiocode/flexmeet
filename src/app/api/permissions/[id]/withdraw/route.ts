import "server-only";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { leaveRequests } from "@/lib/db/schema";
import { getActor, errorResponse, Errors } from "@/server/http";
import { lockLeaveMeetings, resolvePending } from "@/server/leave-meetings";
import { buildLeaves } from "@/server/serialize";
import { recomputeStreaks } from "@/server/streak";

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

    const updated = await db.transaction(async tx => {
      const events = await lockLeaveMeetings(tx, row);
      const [result] = await tx.update(leaveRequests)
        .set({ status: "withdrawn", updatedAt: new Date() })
        .where(and(eq(leaveRequests.id, id), eq(leaveRequests.status, "pending"))).returning();
      if (!result) throw Errors.conflict("NOT_PENDING", "Pengajuan ini sudah ditinjau.");
      for (const event of events) await resolvePending(tx, actor.userId, event);
      await recomputeStreaks([actor.userId], tx);
      return result;
    });
    return NextResponse.json(buildLeaves([updated], new Map())[0]);
  } catch (err) {
    return errorResponse(err);
  }
}
