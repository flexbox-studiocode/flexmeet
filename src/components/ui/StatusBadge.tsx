import React from "react";

export type BadgeTone =
  | "success"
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
  // Hadir, Aktif, Disetujui
  success: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15",
  // Absensi dibuka, Dibuka, Berlaku
  blue: "bg-fb-blue-soft text-fb-blue ring-1 ring-inset ring-fb-blue/20",
  // Pill on dark navy hero card
  blueLight: "bg-white/15 text-white ring-1 ring-inset ring-white/25 backdrop-blur-sm",
  // Terlambat, Menunggu, Menunggu aktivasi, Menunggu tinjauan
  mid: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20",
  // Terjadwal, Izin, Selesai, Ditutup, Belum aktif
  neutral: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/15",
  // Tidak hadir, Ditangguhkan, Ditolak, Dibatalkan, Tidak aktif
  muted: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15",
};

const DOT_CLASSES: Partial<Record<BadgeTone, string>> = {
  success: "bg-emerald-500",
  blue: "bg-fb-blue",
  blueLight: "bg-sky-300",
  mid: "bg-amber-500",
  muted: "bg-rose-500",
};

export function StatusBadge({
  children,
  tone = "blue",
  minWidth = true,
  className = "",
}: StatusBadgeProps) {
  const dot = DOT_CLASSES[tone];
  return (
    <span
      className={`inline-flex min-h-7 items-center justify-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold leading-snug text-center ${
        minWidth ? "min-w-[82px]" : ""
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} aria-hidden />}
      <span>{children}</span>
    </span>
  );
}

export function attendanceBadgeTone(status: string): BadgeTone {
  switch (status) {
    case "present":
      return "success";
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
      return "success";
    case "pending":
      return "mid";
    case "withdrawn":
      return "neutral";
    default:
      return "muted";
  }
}

export function accountBadgeTone(status: string): BadgeTone {
  switch (status) {
    case "active":
      return "success";
    case "invited":
      return "mid";
    case "archived":
      return "neutral";
    default:
      return "muted";
  }
}
