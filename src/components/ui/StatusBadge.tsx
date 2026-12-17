import React from "react";

export type BadgeTone =
  | "blue"
  | "blueLight"
  | "mid"
  | "neutral"
  | "muted";

interface StatusBadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  minWidth?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  // Hadir, Aktif, Dibuka, Disetujui, Disertakan, Berlaku
  blue: "bg-fb-blue-soft text-fb-blue",
  // Absensi dibuka pill on dark navy hero card
  blueLight: "bg-fb-blue-light text-fb-ink",
  // Terlambat, Menunggu, Menunggu aktivasi, Menunggu tinjauan
  mid: "bg-amber-100 text-amber-900",
  // Terjadwal, Izin, Selesai, Ditutup, Ditolak, Dikecualikan, Belum aktif
  neutral: "bg-fb-slate-soft text-fb-ink-secondary",
  // Tidak hadir, Ditangguhkan, Tidak aktif
  muted: "bg-rose-50 text-rose-800",
};

export function StatusBadge({
  children,
  tone = "blue",
  minWidth = true,
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex min-h-7 items-center justify-center rounded-full px-3 py-1 text-xs font-semibold leading-snug text-center ${
        minWidth ? "min-w-[82px]" : ""
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function attendanceBadgeTone(status: string): BadgeTone {
  switch (status) {
    case "present":
      return "blue";
    case "late":
      return "mid";
    case "excused":
      return "neutral";
    case "pending_review":
      return "mid";
    default:
      return "muted";
  }
}

export function leaveBadgeTone(status: string): BadgeTone {
  switch (status) {
    case "approved":
      return "blue";
    case "pending":
      return "mid";
    default:
      return "muted";
  }
}

export function accountBadgeTone(status: string): BadgeTone {
  switch (status) {
    case "active":
      return "blue";
    case "invited":
      return "mid";
    default:
      return "muted";
  }
}
