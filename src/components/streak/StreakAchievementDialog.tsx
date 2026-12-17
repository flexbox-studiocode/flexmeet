"use client";

import { useState } from "react";
import type { MemberStreak, UserAccount } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import { exportCard, downloadBlob, streakCardFileName } from "@/lib/card/export";
import { renderSceneToCanvas } from "@/lib/card/render";
import { sceneToSvg } from "@/lib/card/scene";
import { STREAK_CARD_SIZES, streakAchievementScene, type StreakCardSize } from "@/lib/card/streak-card";
import { StreakAchievementCard } from "./StreakAchievementCard";

const FORMATS = ["png", "jpeg", "webp", "svg", "pdf"] as const;
type Format = (typeof FORMATS)[number];

export function StreakAchievementDialog({
  member,
  streak,
  open,
  onClose,
}: {
  member: UserAccount;
  streak: MemberStreak;
  open: boolean;
  onClose: () => void;
}) {
  const { showToast } = useFlexMeet();
  const [size, setSize] = useState<StreakCardSize>("portrait");
  const [busy, setBusy] = useState(false);

  async function download(format: Format) {
    if (busy) return;
    setBusy(true);
    const ext = format === "jpeg" ? "jpg" : format;
    const filename = streakCardFileName(member.name, ext);
    try {
      const scene = streakAchievementScene(member, streak, size);
      if (format === "svg") {
        const blob = new Blob([sceneToSvg(scene)], { type: "image/svg+xml;charset=utf-8" });
        downloadBlob(blob, filename);
        showToast("Kartu streak diunduh", `Format SVG disimpan (${filename}).`);
        return;
      }
      const canvas = await renderSceneToCanvas(scene);
      const result = await exportCard(canvas, {
        format,
        filename,
      });
      downloadBlob(result.blob, filename);
      if (result.url) URL.revokeObjectURL(result.url);
      showToast("Kartu streak diunduh", `Format ${ext.toUpperCase()} disimpan.`);
    } catch (err) {
      showToast("Ekspor kartu gagal", apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (busy) return;
    setBusy(true);
    const filename = streakCardFileName(member.name, "png");
    const scene = streakAchievementScene(member, streak, size);
    try {
      if (navigator.share && navigator.canShare) {
        const canvas = await renderSceneToCanvas(scene);
        const result = await exportCard(canvas, { format: "png", filename });
        const file = new File([result.blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Pencapaian streak FlexMeet" });
          if (result.url) URL.revokeObjectURL(result.url);
          return;
        }
        if (result.url) URL.revokeObjectURL(result.url);
      }
    } catch {
      // User cancellation or unsupported share: use download fallback.
    } finally {
      setBusy(false);
    }
    await download("png");
  }

  return (
    <Modal open={open} onClose={onClose} title="Kartu pencapaian streak">
      <div className="space-y-4">
        <label className="block text-sm font-semibold text-fb-ink">
          Ukuran kartu
          <select
            value={size}
            onChange={(event) => setSize(event.target.value as StreakCardSize)}
            className="mt-1 block h-11 w-full rounded-lg border border-fb-border bg-white px-3"
          >
            <option value="portrait">Portrait · 1080 × 1350</option>
            <option value="landscape">Landscape · 1920 × 1080</option>
            <option value="square">Square · 1080 × 1080</option>
          </select>
        </label>
        <StreakAchievementCard member={member} streak={streak} size={size} />
        <p className="text-xs text-fb-ink-secondary">
          {STREAK_CARD_SIZES[size].width} × {STREAK_CARD_SIZES[size].height} px
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {FORMATS.map((format) => (
              <Button
                key={format}
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void download(format)}
              >
                {format === "jpeg" ? "JPG" : format.toUpperCase()}
              </Button>
            ))}
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void share()}
            >
              Bagikan
            </Button>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Modal>
  );
}
