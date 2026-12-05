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
  blue: "bg-[#deebff] text-[#2052a0]",
  // Absensi dibuka pill on dark navy hero card
  blueLight: "bg-[#bedaff] text-[#162644]",
  // Terlambat, Menunggu, Menunggu aktivasi, Menunggu tinjauan
  mid: "bg-[#e5edfc] text-[#183a71]",
  // Terjadwal, Izin, Selesai, Ditutup, Ditolak, Dikecualikan, Belum aktif
  neutral: "bg-[#e8eff9] text-[#4a5d7a]",
  // Tidak hadir, Ditangguhkan, Tidak aktif
  muted: "bg-[#eaf0f9] text-[#162644]",
};

export function StatusBadge({
  children,
  tone = "blue",
  minWidth = true,
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex h-[25px] items-center justify-center rounded-[5px] px-3 text-[11px] font-bold leading-none whitespace-nowrap ${
        minWidth ? "min-w-[103px]" : ""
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
    case "pending_review":
      return "neutral";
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
