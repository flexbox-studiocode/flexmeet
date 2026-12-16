import "server-only";
import {
  isPastJakartaDate,
  isValidCalendarDate,
  jakartaTodayIso,
} from "@/lib/datetime";
import { isValidHhmm as isValidHhmmShared, validateMeetingSchedule } from "@/lib/meeting-schedule";
import { Errors } from "./errors";

/** FlexMeet runs on Asia/Jakarta (UTC+7, no DST). */
export const DEFAULT_TIMEZONE = "Asia/Jakarta (WIB)";

export { jakartaTodayIso };

/** True only for a 24-hour wall-clock time in canonical HH:mm form. */
export function isValidHhmm(value: string): boolean {
  return isValidHhmmShared(value);
}

/** Build a Date from a `YYYY-MM-DD` date and valid `HH:mm` time in WIB. */
export function jakartaDateTime(dateStr: string, hhmm: string): Date {
  if (!isValidHhmm(hhmm)) {
    throw Errors.validation("Waktu harus memakai format HH:mm antara 00:00 dan 23:59.");
  }
  return new Date(`${dateStr}T${hhmm}:00+07:00`);
}

export function addMinutes(base: Date, minutes: number): Date {
  return new Date(base.getTime() + minutes * 60_000);
}

export function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60_000);
}

/** Validate a meeting calendar date against WIB today. Throws a tagged error. */
export function assertMeetingDate(dateStr: string): void {
  if (!isValidCalendarDate(dateStr)) {
    throw Errors.validation("Tanggal pertemuan tidak valid.");
  }
  if (isPastJakartaDate(dateStr)) throw Errors.pastDate();
}

export interface MeetingTimeInput {
  startsAt: Date;
  endsAt: Date;
  checkinOpensAt: Date;
  checkinClosesAt: Date;
  lateAfter: Date;
  date?: string;
}

/** Shared time-window rules for one-time and recurring meetings. */
export function assertMeetingTimes(input: MeetingTimeInput): void {
  const toHhmm = (date: Date) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const get = (type: string) =>
      parts.find((part) => part.type === type)?.value ?? "00";
    return `${get("hour")}:${get("minute")}`;
  };
  const date =
    input.date ??
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .format(input.startsAt)
      .replace(/\//g, "-");
  // Re-run the shared minute-aware schedule validator. The date policy is
  // checked by assertMeetingDate, so this guard only reports the time window.
  const errors = validateMeetingSchedule(
    {
      date,
      startTime: toHhmm(input.startsAt),
      endTime: toHhmm(input.endsAt),
      checkinOpenTime: toHhmm(input.checkinOpensAt),
      checkinCloseTime: toHhmm(input.checkinClosesAt),
      lateAfterTime: toHhmm(input.lateAfter),
    },
    new Date(0)
  );
  delete errors.date;
  const first = Object.values(errors)[0];
  if (first) throw Errors.validation(first);
}
