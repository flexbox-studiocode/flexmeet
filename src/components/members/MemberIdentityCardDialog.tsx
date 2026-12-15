"use client";

import React, { useState } from "react";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { MemberIdentityCard } from "./MemberIdentityCard";
import { exportCard, downloadBlob, idCardFileName } from "@/lib/card/export";
import { memberIdentityScene } from "@/lib/card/member-card";
import { renderSceneToCanvas } from "@/lib/card/render";

export function MemberIdentityCardDialog({
  memberId,
  triggerLabel = "Lihat Kartu Identitas",
  triggerClassName = "relative flex h-[46px] w-full items-center justify-center rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]",
}: {
  memberId?: string;
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const { state, currentUser, showToast } = useFlexMeet();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const member = memberId
    ? state.users.find((u) => u.id === memberId) ?? null
    : currentUser;

  if (!member) return null;

  const handleDownload = async (format: "png" | "jpeg" | "webp" | "svg" | "pdf") => {
    setBusy(true);
    const ext = format === "jpeg" ? "jpg" : format;
    const filename = idCardFileName(member.name, ext);
    try {
      const scene = memberIdentityScene(member, "front");
      const canvas = await renderSceneToCanvas(scene, 1);
      const res = await exportCard(canvas, {
        format,
        filename,
        pdfPageSize: { width: 242.65, height: 153.01 },
      });
      downloadBlob(res.blob, filename);
      if (res.url) URL.revokeObjectURL(res.url);
      showToast("Kartu identitas diunduh", `Format ${ext.toUpperCase()} disimpan.`);
    } catch (err) {
      showToast("Gagal mengekspor kartu", apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={triggerClassName}
        aria-label={`Lihat kartu identitas ${member.name}`}
      >
        <span className="text-[13px] font-medium">{triggerLabel}</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Kartu Identitas — ${member.name}`}
      >
        <div className="space-y-4">
          <MemberIdentityCard memberId={member.id} />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#d8e2f2] pt-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => handleDownload("png")}>
                PNG
              </Button>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => handleDownload("jpeg")}>
                JPG
              </Button>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => handleDownload("svg")}>
                SVG
              </Button>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => handleDownload("pdf")}>
                PDF
              </Button>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Tutup
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
