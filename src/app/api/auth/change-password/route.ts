import "server-only";
import { NextResponse } from "next/server";

/**
 * Ubah kata sandi mandiri anggota sudah dihapus sesuai kebijakan (Task 9).
 * Reset kata sandi hanya melalui admin di `/api/admin/members/[id]/password`.
 * Endpoint sengaja menolak tanpa membaca input apa pun.
 */
export async function POST(): Promise<Response> {
  return NextResponse.json(
    {
      code: "FORBIDDEN",
      message: "Perubahan kata sandi mandiri dinonaktifkan. Hubungi admin FlexBox.",
    },
    { status: 403 }
  );
}