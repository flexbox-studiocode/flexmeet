import { NextResponse } from "next/server";
import { z } from "zod";
import { getActor } from "@/server/http";
import { errorResponse } from "@/server/http";
import { performCheckin } from "@/server/checkin";

const schema = z.object({
  qrCredential: z.string().min(1, "QR tidak terbaca."),
  meetingId: z.string().optional(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await getActor(request);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Data tidak valid." },
        { status: 422 }
      );
    }
    const result = await performCheckin({
      method: "qr",
      credential: parsed.data.qrCredential,
      meetingId: parsed.data.meetingId,
      actor,
      request,
    });
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
