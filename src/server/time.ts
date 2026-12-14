import "server-only";
import {
  isPastJakartaDate,
  isValidCalendarDate,
  jakartaTodayIso,
} from "@/lib/datetime";
import { Errors } from "./errors";

/** FlexMeet runs on Asia/Jakarta (UTC+7, no DST). */
export const DEFAULT_TIMEZONE = "Asia/Jakarta (WIB)";

export { jakartaTodayIso };

/** Build a Date from a `YYYY-MM-DD` date and `HH:mm` time interpreted as WIB. */
export function jakartaDateTime(dateStr: string, hhmm: string): Date {
  const [rawH, rawM] = hhmm.split(":").map((v) => Number(v));
  const h = String(Number.isFinite(rawH) ? rawH : 0).padStart(2, "0");
  const m = String(Number.isFinite(rawM) ? rawM : 0).padStart(2, "0");
  return new Date(`${dateStr}T${h}:${m}:00+07:00`);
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
}

/** Shared time-window rules for one-time and recurring meetings. */
export function assertMeetingTimes(input: MeetingTimeInput): void {
  if (input.endsAt <= input.startsAt) {
    throw Errors.validation("Waktu selesai harus setelah waktu mulai.");
  }
  if (input.checkinClosesAt <= input.checkinOpensAt) {
    throw Errors.validation("Waktu tutup check-in harus setelah waktu buka.");
  }
  if (
    input.lateAfter < input.checkinOpensAt ||
    input.lateAfter > input.checkinClosesAt
  ) {
    throw Errors.validation(
      "Batas terlambat harus berada di dalam jendela check-in."
    );
  }
}
