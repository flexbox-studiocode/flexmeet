"use client";

import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { usePrivateImage } from "@/lib/api/private-image";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Unggah/hapus avatar anggota. Berkas dibaca di browser menjadi data URL lalu
 * dikirim ke API; validasi MIME, magic bytes, dan ukuran diulang di server.
 */
export function MemberAvatarUpload({
  memberId,
  name,
  initials,
  avatarUrl,
}: {
  memberId: string;
  name: string;
  initials: string;
  avatarUrl: string | null;
}) {
  const { uploadMemberAvatar, removeMemberAvatar, showToast } = useFlexMeet();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const { src: resolvedAvatar } = usePrivateImage(avatarUrl, revision);

  const src = preview ?? resolvedAvatar;

  const handlePick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset agar berkas yang sama bisa dipilih ulang setelah gagal.
    event.target.value = "";
    if (!file) return;

    // Pemeriksaan awal di client; server tetap memvalidasi ulang.
    if (!ALLOWED_TYPES.includes(file.type)) {
      showToast("Format foto tidak didukung", "Gunakan JPEG, PNG, atau WebP.");
      return;
    }
    if (file.size > MAX_BYTES) {
      showToast("Ukuran foto terlalu besar", "Ukuran maksimal 5 MB.");
      return;
    }

    setBusy(true);
    const reader = new FileReader();
    reader.onerror = () => {
      setBusy(false);
      showToast("Gagal membaca foto", "Coba pilih berkas lain.");
    };
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : null;
      if (!dataUrl) {
        setBusy(false);
        showToast("Gagal membaca foto", "Coba pilih berkas lain.");
        return;
      }
      setPreview(dataUrl);
      try {
        await uploadMemberAvatar(memberId, dataUrl);
        setRevision((n) => n + 1);
        setPreview(null);
        showToast("Foto avatar diperbarui", `Foto ${name} berhasil diunggah.`);
      } catch (err) {
        setPreview(null);
        showToast(
          "Gagal mengunggah foto",
          err instanceof Error ? err.message : "Terjadi kesalahan."
        );
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemove = async () => {
    setBusy(true);
    try {
      await removeMemberAvatar(memberId);
      setPreview(null);
      showToast("Foto avatar dihapus", `Foto ${name} telah dihapus.`);
    } catch (err) {
      showToast(
        "Gagal menghapus foto",
        err instanceof Error ? err.message : "Terjadi kesalahan."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={`Foto avatar ${name}`}
          className="h-[56px] w-[56px] shrink-0 rounded-full object-cover"
        />
      ) : (
        <Avatar initials={initials} size="lg" />
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handlePick}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? "Mengunggah..." : "Unggah foto"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || !avatarUrl}
          onClick={handleRemove}
        >
          Hapus foto
        </Button>
      </div>
    </div>
  );
}
