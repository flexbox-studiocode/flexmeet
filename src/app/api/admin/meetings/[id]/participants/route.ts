import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { meetingParticipants, meetings } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson, Errors } from "@/server/http";
import { assertParticipantsExist, getMeetingDto } from "@/server/meetings";

const schema = z.object({
  participantIds: z.array(z.string().min(1)),
});

export async function PUT(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const actor = await requireAdmin(request);
    const { id } = await ctx.params;
    const { participantIds } = await readJson(request, schema);

    const db = getDb();
    const [meeting] = await db.select().from(meetings).where(eq(meetings.id, id)).limit(1);
    if (!meeting) throw Errors.notFound("Pertemuan tidak ditemukan.");

    await assertParticipantsExist(participantIds);

    const unique = [...new Set(participantIds)];
    await db.transaction(async (tx) => {
      await tx.delete(meetingParticipants).where(eq(meetingParticipants.meetingId, id));
      if (unique.length > 0) {
        await tx.insert(meetingParticipants).values(
          unique.map((userId) => ({
            meetingId: id,
            userId,
            addedBy: actor.userId,
          }))
        );
      }
    });

    return NextResponse.json(await getMeetingDto(id));
  } catch (err) {
    return errorResponse(err);
  }
}
