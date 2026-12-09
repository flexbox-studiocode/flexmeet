import "server-only";

/** FlexMeet runs on Asia/Jakarta (UTC+7, no DST). */
export const DEFAULT_TIMEZONE = "Asia/Jakarta (WIB)";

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
