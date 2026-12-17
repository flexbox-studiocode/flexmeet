import "server-only";
import { NextResponse } from "next/server";
import { requireAdmin, errorResponse } from "@/server/http";
import { closeDueMeetings } from "@/server/closure";
import { getSessionDto } from "@/server/sessions";

/**
 * Read the attendance session of a meeting (admin only), including the current
 * QR / backup token. Every meeting gets a `not_open` session on creation, so a
 * 404 here means the meeting itself is unknown.
 *
 * Secrets are only ever revealed through this admin-authenticated route; members
 * never receive `qrCodeValue` / `backupToken` in their bootstrap snapshot.
 */
export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    await requireAdmin(request);
    const { id } = await ctx.params;
    await closeDueMeetings(id);
    return NextResponse.json(await getSessionDto(id), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
