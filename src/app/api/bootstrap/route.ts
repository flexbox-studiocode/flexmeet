import { NextResponse } from "next/server";
import { getActor, errorResponse } from "@/server/http";
import { loadSnapshot } from "@/server/snapshot";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await getActor(request);
    const snapshot = await loadSnapshot(actor);
    return NextResponse.json(snapshot, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * Demo-data reset hook. Only an authenticated admin may trigger it; the DB-backed
 * implementation is intentionally a no-op for now (returns the current snapshot)
 * so it can never destroy production data through the public API.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await getActor(request);
    if (actor.role !== "admin") {
      return NextResponse.json(
        { code: "FORBIDDEN", message: "Akses ditolak." },
        { status: 403 }
      );
    }
    const snapshot = await loadSnapshot(actor);
    return NextResponse.json(snapshot, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
