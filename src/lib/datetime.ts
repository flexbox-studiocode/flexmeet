export const WIB_TIME_ZONE = "Asia/Jakarta";

function part(parts: Intl.DateTimeFormatPart[], type: string): string {
  return parts.find((p) => p.type === type)?.value ?? "";
}

/**
 * Calendar date (YYYY-MM-DD) of `now` in Asia/Jakarta (UTC+7, no DST).
 * Built from Intl parts so it never depends on the host/browser timezone.
 */
export function jakartaTodayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: WIB_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  return `${part(parts, "year")}-${part(parts, "month")}-${part(parts, "day")}`;
}

/** True only for a real calendar date written as YYYY-MM-DD. */
export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
}

/** True when `dateStr` is a valid calendar date earlier than today in WIB. */
export function isPastJakartaDate(
  dateStr: string,
  now: Date = new Date()
): boolean {
  return isValidCalendarDate(dateStr) && dateStr < jakartaTodayIso(now);
}
