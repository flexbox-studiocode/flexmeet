import { formatShortDate } from "./format";
import type { AttendanceRecord, Meeting } from "./types";

export type ReportRange = "4weeks" | "8weeks" | "all";

export const REPORT_RANGE_LABELS: Record<ReportRange, string> = {
  "4weeks": "4 minggu terakhir",
  "8weeks": "8 minggu terakhir",
  all: "Semua periode",
};

export interface ReportSummary {
  rate: number;
  totalCheckins: number;
  present: number;
  late: number;
  excused: number;
  absent: number;
  finishedMeetings: number;
}

export interface ReportTrendBar {
  label: string;
  pct: number;
  highlight?: boolean;
}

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

function jakartaYearMonth(iso: string): { key: string; year: number; month: number } {
  const wibMs = new Date(iso).getTime() + 7 * 60 * 60 * 1000;
  const wib = new Date(wibMs);
  const year = wib.getUTCFullYear();
  const month = wib.getUTCMonth();
  return {
    key: `${year}-${String(month + 1).padStart(2, "0")}`,
    year,
    month,
  };
}

/**
 * Selects non-cancelled meetings with completed or ongoing status sorted ascending
 * by `startsAt`, then slices by the chosen reporting range.
 */
export function selectMeetingsForRange(
  meetings: Meeting[],
  range: ReportRange
): Meeting[] {
  const eligible = meetings
    .filter((m) => m.status === "completed" || m.status === "ongoing")
    .sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
    );

  if (range === "4weeks") return eligible.slice(-4);
  if (range === "8weeks") return eligible.slice(-8);
  return eligible;
}

/**
 * Computes summary KPI metrics strictly from meetings within the chosen range
 * and their associated attendance records. Returns 0% (never fabricated) when empty.
 */
export function computeReportSummary(
  meetings: Meeting[],
  records: AttendanceRecord[],
  range: ReportRange
): ReportSummary {
  const rangedMeetings = selectMeetingsForRange(meetings, range);
  const meetingIds = new Set(rangedMeetings.map((m) => m.id));
  const validRecords = records.filter((r) => meetingIds.has(r.meetingId));

  const present = validRecords.filter((r) => r.status === "present").length;
  const late = validRecords.filter((r) => r.status === "late").length;
  const excused = validRecords.filter((r) => r.status === "excused").length;
  // Approved leave (excused) and an unresolved review never penalize the
  // attendance percentage. Only an explicit absent record is denominator.
  const absent = validRecords.filter((r) => r.status === "absent").length;

  const totalCheckins = present + late;
  const denominator = totalCheckins + absent;
  const rate = denominator > 0 ? Math.round((totalCheckins / denominator) * 100) : 0;

  return {
    rate,
    totalCheckins,
    present,
    late,
    excused,
    absent,
    finishedMeetings: rangedMeetings.length,
  };
}

/**
 * Computes bar chart trend data dynamically from real meetings and records.
 * - For `4weeks` / `8weeks`: one bar per meeting in chronological order.
 * - For `all`: aggregates meetings by Jakarta calendar month (`YYYY-MM`).
 */
export function computeReportTrend(
  meetings: Meeting[],
  records: AttendanceRecord[],
  range: ReportRange
): ReportTrendBar[] {
  const rangedMeetings = selectMeetingsForRange(meetings, range);
  if (rangedMeetings.length === 0) return [];

  if (range === "all") {
    const groups = new Map<
      string,
      { year: number; month: number; checkedIn: number; total: number }
    >();
    const years = new Set<number>();

    for (const meeting of rangedMeetings) {
      const ym = jakartaYearMonth(meeting.startsAt);
      years.add(ym.year);
      const bucket = groups.get(ym.key) ?? {
        year: ym.year,
        month: ym.month,
        checkedIn: 0,
        total: 0,
      };
      const meetingRecs = records.filter((r) => r.meetingId === meeting.id);
      const checkedIn = meetingRecs.filter(
        (r) => r.status === "present" || r.status === "late"
      ).length;
      bucket.checkedIn += checkedIn;
      bucket.total += meetingRecs.length;
      groups.set(ym.key, bucket);
    }

    const entries = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
    const multiYear = years.size > 1;
    return entries.map(([, b], idx) => ({
      label: multiYear
        ? `${MONTHS_SHORT[b.month]} '${String(b.year).slice(-2)}`
        : MONTHS_SHORT[b.month],
      pct: b.total > 0 ? Math.round((b.checkedIn / b.total) * 100) : 0,
      highlight: idx === entries.length - 1,
    }));
  }

  const labelCounts = new Map<string, number>();
  const rawBars = rangedMeetings.map((meeting) => {
    const baseLabel = formatShortDate(meeting.startsAt);
    const seen = (labelCounts.get(baseLabel) ?? 0) + 1;
    labelCounts.set(baseLabel, seen);
    const meetingRecs = records.filter((r) => r.meetingId === meeting.id);
    const checkedIn = meetingRecs.filter(
      (r) => r.status === "present" || r.status === "late"
    ).length;
    const denominator = meetingRecs.length;
    const pct = denominator > 0 ? Math.round((checkedIn / denominator) * 100) : 0;
    return { baseLabel, seen, pct };
  });

  return rawBars.map((item, idx) => ({
    label: item.seen > 1 ? `${item.baseLabel} (${item.seen})` : item.baseLabel,
    pct: item.pct,
    highlight: idx === rawBars.length - 1,
  }));
}
