import { attendanceRate, countStatus, isQualifyingMeeting, wibDate } from "./attendance-report";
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
  pendingReview: number;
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

/** A rolling range includes today and the previous 27 or 55 WIB dates. */
export function rangeStart(range: ReportRange, now: Date) {
  if (range === "all") return "";
  const days = range === "4weeks" ? 28 : 56;
  return wibDate(new Date(now.getTime() - (days - 1) * 86_400_000).toISOString());
}

export function selectMeetingsForRange(
  meetings: Meeting[],
  range: ReportRange,
  now = new Date()
): Meeting[] {
  const start = rangeStart(range, now);
  return meetings
    .filter(m => isQualifyingMeeting(m, now) && (!start || wibDate(m.startsAt) >= start))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id));
}

function meetingTotals(meetings: Meeting[], records: AttendanceRecord[]) {
  const byKey = new Map(records.map(r => [`${r.meetingId}:${r.userId}`, r.status]));
  return meetings.map(meeting => {
    const counts = { present: 0, late: 0, absent: 0, excused: 0, pendingReview: 0 };
    for (const id of new Set(meeting.participantIds)) {
      const status = byKey.get(`${meeting.id}:${id}`);
      if (status) countStatus(counts, status);
    }
    return { ...counts, startsAt: meeting.startsAt };
  });
}

export function computeReportSummary(
  meetings: Meeting[],
  records: AttendanceRecord[],
  range: ReportRange,
  now = new Date()
): ReportSummary {
  const rows = meetingTotals(selectMeetingsForRange(meetings, range, now), records);
  const result = {
    rate: 0, totalCheckins: 0, present: 0, late: 0, excused: 0, absent: 0,
    pendingReview: 0, finishedMeetings: rows.length,
  };
  for (const row of rows) {
    result.present += row.present;
    result.late += row.late;
    result.excused += row.excused;
    result.absent += row.absent;
    result.pendingReview += row.pendingReview;
  }
  result.rate = attendanceRate(result);
  result.totalCheckins = result.present + result.late;
  return result;
}

export function computeReportTrend(
  meetings: Meeting[],
  records: AttendanceRecord[],
  range: ReportRange,
  now = new Date()
): ReportTrendBar[] {
  const rows = meetingTotals(selectMeetingsForRange(meetings, range, now), records);
  if (range === "all") {
    const months = new Map<string, { present: number; late: number; absent: number }>();
    for (const row of rows) {
      const month = wibDate(row.startsAt).slice(0, 7);
      const totals = months.get(month) ?? { present: 0, late: 0, absent: 0 };
      totals.present += row.present;
      totals.late += row.late;
      totals.absent += row.absent;
      months.set(month, totals);
    }
    const multiYear = new Set([...months.keys()].map(key => key.slice(0, 4))).size > 1;
    return [...months].map(([key, totals], idx) => ({
      label: MONTHS_SHORT[Number(key.slice(5)) - 1] + (multiYear ? ` '${key.slice(2, 4)}` : ""),
      pct: attendanceRate(totals),
      highlight: idx === months.size - 1,
    }));
  }

  const labelCounts = new Map<string, number>();
  return rows.map((row, idx) => {
    const label = formatShortDate(row.startsAt);
    const seen = (labelCounts.get(label) ?? 0) + 1;
    labelCounts.set(label, seen);
    return {
      label: seen === 1 ? label : `${label} (${seen})`,
      pct: attendanceRate(row),
      highlight: idx === rows.length - 1,
    };
  });
}
