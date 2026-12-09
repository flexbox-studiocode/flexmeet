import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getActor, errorResponse } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";

const schema = z.object({
  currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi."),
  newPassword: z.string().min(8, "Kata sandi baru minimal 8 karakter.").max(128),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await getActor(request);

    if (!rateLimit(`change-password:${actor.userId}`, 5, 60_000)) {
      return NextResponse.json(
        { code: "RATE_LIMITED", message: "Terlalu banyak percobaan. Coba lagi nanti." },
        { status: 429 }
      );
    }

    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Data tidak valid.",
        },
        { status: 422 }
      );
    }

    await auth.api.changePassword({
      headers: await headers(),
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
    });

    return new NextResponse(null, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (/password/i.test(message) && /invalid|incorrect/i.test(message)) {
      return NextResponse.json(
        { code: "INVALID_PASSWORD", message: "Kata sandi saat ini tidak cocok." },
        { status: 400 }
      );
    }
    return errorResponse(err);
  }
}
