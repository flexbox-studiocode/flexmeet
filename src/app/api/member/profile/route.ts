import "server-only";
import { NextResponse } from "next/server";

/**
 * Profil mandiri anggota sudah dihapus sesuai kebijakan (Task 9).
 * Perubahan profil hanya melalui admin di `/api/admin/members/[id]`.
 * Endpoint sengaja menolak tanpa membaca input apa pun.
 */
export async function PATCH(): Promise<Response> {
  return NextResponse.json(
    {
      code: "FORBIDDEN",
      message: "Pengelolaan profil mandiri dinonaktifkan. Hubungi admin FlexBox.",
    },
    { status: 403 }
  );
}