import "server-only";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { systemSettings } from "@/lib/db/schema";
import { requireAdmin, errorResponse, readJson } from "@/server/http";
import { buildSettings } from "@/server/serialize";

const schema = z.object({
  timezone: z.string().min(1, "Zona waktu wajib dipilih."),
  checkinLeadMinutes: z.coerce.number().int().min(0).max(120),
  checkinCloseMinutes: z.coerce.number().int().min(5).max(180),
  lateAfterMinutes: z.coerce.number().int().min(0).max(120),
  backupTokenLength: z.coerce.number().int().min(6).max(12),
});

export async function PUT(request: Request): Promise<Response> {
  try {
    await requireAdmin(request);
    const dto = await readJson(request, schema);
    const db = getDb();

    const [existing] = await db.select().from(systemSettings).limit(1);
    if (existing) {
      await db.update(systemSettings).set({ ...dto, updatedAt: new Date() }).where(eq(systemSettings.id, existing.id));
    } else {
      await db.insert(systemSettings).values({ id: "default", ...dto });
    }

    const [row] = await db.select().from(systemSettings).limit(1);
    return NextResponse.json(buildSettings(row ?? null));
  } catch (err) {
    return errorResponse(err);
  }
}
