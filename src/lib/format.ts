import type {
  AccountStatus,
  AttendanceStatus,
  CheckinMethod,
  LeaveRequestStatus,
  MeetingStatus,
  SessionStatus,
} from "./types";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const MONTHS_LONG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const DAYS_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const DAYS_LONG = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

function getJakartaParts(iso: string) {
  const date = new Date(iso);
  // Shift to UTC+7 (Asia/Jakarta) deterministically so SSR and CSR render identically
  const wibMs = date.getTime() + 7 * 60 * 60 * 1000;
  const wib = new Date(wibMs);
  return {
    year: wib.getUTCFullYear(),
    month: wib.getUTCMonth(),
    day: wib.getUTCDate(),
    weekday: wib.getUTCDay(),
    hours: wib.getUTCHours(),
    minutes: wib.getUTCMinutes(),
  };
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatTimeWib(iso: string, includeSuffix = true): string {
  const p = getJakartaParts(iso);
  const t = `${pad2(p.hours)}:${pad2(p.minutes)}`;
  return includeSuffix ? `${t} WIB` : t;
}

export function formatTimeRangeWib(startIso: string, endIso: string): string {
  return `${formatTimeWib(startIso, false)}–${formatTimeWib(endIso, true)}`;
}

export function formatShortDate(iso: string): string {
  const p = getJakartaParts(iso);
  return `${p.day} ${MONTHS_SHORT[p.month]}`;
}

export function formatShortDateYear(iso: string): string {
  const p = getJakartaParts(iso);
  return `${p.day} ${MONTHS_SHORT[p.month]} ${p.year}`;
}

export function formatLongDate(iso: string): string {
  const p = getJakartaParts(iso);
  return `${p.day} ${MONTHS_LONG[p.month]} ${p.year}`;
}

export function formatFullDayDate(iso: string): string {
  const p = getJakartaParts(iso);
  return `${DAYS_LONG[p.weekday]}, ${p.day} ${MONTHS_LONG[p.month]} ${p.year}`;
}

export function formatDayShortDate(iso: string): string {
  const p = getJakartaParts(iso);
  return `${DAYS_SHORT[p.weekday]}, ${p.day} ${MONTHS_SHORT[p.month]} ${p.year}`;
}

export function formatDayLongDateNoYear(iso: string): string {
  const p = getJakartaParts(iso);
  return `${DAYS_LONG[p.weekday]}, ${p.day} ${MONTHS_LONG[p.month]}`;
}

export function formatScheduleInline(iso: string): string {
  return `${formatShortDate(iso)} · ${formatTimeWib(iso)}`;
}

export function formatSubmittedAt(iso: string): string {
  return `${formatShortDateYear(iso)} · ${formatTimeWib(iso)}`;
}

export function formatCompactTimestamp(iso: string): string {
  return `${formatShortDate(iso)} · ${formatTimeWib(iso, false)}`;
}

export function formatTokenDisplay(raw: string, maxLength = 12): string {
  const clean = raw.replace(/\D/g, "").slice(0, maxLength);
  if (clean.length <= 4) return clean;
  return clean.replace(/(.{4})(?=.)/g, "$1 ").trim();
}

export function formatTokenSpaced(raw: string, maxLength = 12): string {
  return raw.replace(/\D/g, "").slice(0, maxLength).split("").join(" ");
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "FB";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

export function attendanceStatusLabel(
  status: AttendanceStatus,
  variant: "member" | "admin" = "member"
): string {
  switch (status) {
    case "present":
      return "Hadir";
    case "late":
      return "Terlambat";
    case "excused":
      return variant === "admin" ? "Izin" : "Izin disetujui";
    case "pending_review":
      return "Menunggu izin";
    case "absent":
      return "Tidak hadir";
  }
}

export function checkinMethodLabel(method: CheckinMethod | null): string {
  switch (method) {
    case "qr":
      return "QR";
    case "token":
      return "Token";
    case "manual":
      return "Manual";
    default:
      return "—";
  }
}

export function leaveStatusLabel(
  status: LeaveRequestStatus,
  verbose = false
): string {
  switch (status) {
    case "pending":
      return verbose ? "Menunggu tinjauan" : "Menunggu";
    case "approved":
      return "Disetujui";
    case "rejected":
      return "Ditolak";
    case "withdrawn":
      return "Dibatalkan";
  }
}

export function accountStatusLabel(status: AccountStatus): string {
  switch (status) {
    case "active":
      return "Aktif";
    case "invited":
      return "Belum aktif";
    case "suspended":
      return "Ditangguhkan";
    case "archived":
      return "Diarsipkan";
  }
}

export function meetingStatusLabel(
  meetingStatus: MeetingStatus,
  sessionStatus?: SessionStatus
): string {
  if (meetingStatus === "cancelled") return "Dibatalkan";
  if (meetingStatus === "completed") return "Selesai";
  if (sessionStatus === "closed") return "Absensi ditutup";
  if (sessionStatus === "open" || meetingStatus === "ongoing") return "Dibuka";
  return "Terjadwal";
}
