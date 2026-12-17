import { NextResponse } from "next/server";
import { z } from "zod";
import { getActor, errorResponse, readJson } from "@/server/http";
import { performCheckin } from "@/server/checkin";

const schema = z.object({
  qrCredential: z.string().trim().min(1, "QR tidak terbaca.").max(512),
  meetingId: z.string().optional(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await getActor(request);
    const data = await readJson(request, schema);
    const result = await performCheckin({
      method: "qr",
      credential: data.qrCredential,
      meetingId: data.meetingId,
      actor,
      request,
    });
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
