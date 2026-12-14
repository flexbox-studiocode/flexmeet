import { redirect } from "next/navigation";

/**
 * Ubah kata sandi mandiri anggota sudah dihapus sesuai kebijakan (Task 9).
 * Reset kata sandi hanya melalui admin. Kunjungan lama dialihkan.
 */
export default function LegacyMemberPasswordPage() {
  redirect("/dashboard");
}