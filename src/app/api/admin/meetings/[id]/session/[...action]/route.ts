import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import {
  closeSession,
  generateToken,
  openSession,
  regenerateQr,
  toggleTokenVisibility,
} from "@/server/sessions";

const openSchema = z.object({
  checkinOpensAt: z.string().datetime({ offset: true }),
  checkinClosesAt: z.string().datetime({ offset: true }),
  lateAfter: z.string().datetime({ offset: true }),
  qrExpiresAt: z.string().datetime({ offset: true }),
});

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string; action: string[] }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id, action } = await ctx.params;
    const route = action.join("/");

    const noStore = { headers: { "Cache-Control": "private, no-store" } };
    switch (route) {
      case "open": {
        const dto = await readJson(request, openSchema);
        const session = await openSession(actor, {
          meetingId: id,
          checkinOpensAt: new Date(dto.checkinOpensAt),
          checkinClosesAt: new Date(dto.checkinClosesAt),
          lateAfter: new Date(dto.lateAfter),
          qrExpiresAt: new Date(dto.qrExpiresAt),
        });
        return NextResponse.json(session, noStore);
      }
      case "close":
        return NextResponse.json(await closeSession(actor, id), noStore);
      case "qr/regenerate":
        return NextResponse.json(await regenerateQr(actor, id), noStore);
      case "token":
        return NextResponse.json(await generateToken(actor, id), noStore);
      case "token/visibility":
        return NextResponse.json(await toggleTokenVisibility(actor, id), noStore);
      default:
        throw Errors.notFound("Aksi sesi tidak dikenal.");
    }
  } catch (err) {
    return errorResponse(err);
  }
}
