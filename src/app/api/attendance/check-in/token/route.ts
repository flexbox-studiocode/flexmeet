import { NextResponse } from "next/server";
import { z } from "zod";
import { getActor, errorResponse, readJson } from "@/server/http";
import { performCheckin } from "@/server/checkin";

const schema = z.object({
  token: z
    .string()
    .max(64)
    .transform((v) => v.replace(/\s+/g, ""))
    .refine((v) => /^\d{6,16}$/.test(v), "Masukkan token cadangan dari admin."),
  meetingId: z.string().optional(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await getActor(request);
    const data = await readJson(request, schema);
    const result = await performCheckin({
      method: "token",
      credential: data.token,
      meetingId: data.meetingId,
      actor,
      request,
    });
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
