import { redirect } from "next/navigation";

/**
 * Profil mandiri anggota sudah dihapus sesuai kebijakan (Task 9).
 * Pengelolaan profil hanya melalui admin. Kunjungan lama dialihkan.
 */
export default function LegacyMemberProfilePage() {
  redirect("/dashboard");
}