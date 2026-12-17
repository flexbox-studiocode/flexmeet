import type { RecurrenceFrequency } from "./types";
import { formatDayShortDate, pad2 } from "./format";

export interface RecurrencePreviewInput {
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  frequency: RecurrenceFrequency;
  interval: number;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  checkinOpenTime: string; // HH:mm
  checkinCloseTime: string; // HH:mm
  lateAfterTime: string; // HH:mm
  participantCount: number;
  maxOccurrences?: number;
}

export interface GeneratedOccurrence {
  dateStr: string;
  dateLabel: string;
  timeRangeLabel: string;
  checkinWindowLabel: string;
  startsAtIso: string;
  endsAtIso: string;
  checkinOpensAtIso: string;
  checkinClosesAtIso: string;
  lateAfterIso: string;
  participantCount: number;
}

function buildWibIso(dateStr: string, hhmm: string): string {
  const [h, m] = hhmm.split(":").map((v) => Number(v) || 0);
  return `${dateStr}T${pad2(h)}:${pad2(m)}:00+07:00`;
}

function addDays(dateStr: string, days: number): string {
  const [y, mo, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function addMonths(dateStr: string, months: number): string {
  const [y, mo, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)
  ).getUTCDate();
  const clamped = Math.min(d, lastDay);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(clamped)}`;
}

export function generateRecurringOccurrences(
  input: RecurrencePreviewInput
): GeneratedOccurrence[] {
  const max = input.maxOccurrences ?? 8;
  const interval = Math.max(1, input.interval || 1);
  const results: GeneratedOccurrence[] = [];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) {
    return results;
  }

  let current = input.startDate;
  const endLimit =
    input.endDate && /^\d{4}-\d{2}-\d{2}$/.test(input.endDate)
      ? input.endDate
      : null;

  for (let i = 0; i < max; i++) {
    if (endLimit && current > endLimit) break;

    const startsAtIso = buildWibIso(current, input.startTime);
    const endsAtIso = buildWibIso(current, input.endTime);
    const checkinOpensAtIso = buildWibIso(current, input.checkinOpenTime);
    const checkinClosesAtIso = buildWibIso(current, input.checkinCloseTime);
    const lateAfterIso = buildWibIso(current, input.lateAfterTime);

    results.push({
      dateStr: current,
      dateLabel: formatDayShortDate(startsAtIso),
      timeRangeLabel: `${input.startTime.replace(":", ".")}–${input.endTime.replace(":", ".")} WIB`,
      checkinWindowLabel: `${input.checkinOpenTime.replace(":", ".")}–${input.checkinCloseTime.replace(":", ".")} WIB`,
      startsAtIso,
      endsAtIso,
      checkinOpensAtIso,
      checkinClosesAtIso,
      lateAfterIso,
      participantCount: input.participantCount,
    });

    current =
      input.frequency === "weekly"
        ? addDays(input.startDate, 7 * interval * (i + 1))
        : addMonths(input.startDate, interval * (i + 1));
  }

  return results;
}
