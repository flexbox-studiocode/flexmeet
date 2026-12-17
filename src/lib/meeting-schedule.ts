import { isValidCalendarDate, isPastJakartaDate } from "@/lib/datetime";

export interface MeetingScheduleInput {
  date: string;
  startTime: string;
  endTime: string;
  checkinOpenTime: string;
  checkinCloseTime: string;
  lateAfterTime: string;
}

export interface MeetingScheduleErrors {
  date?: string;
  startTime?: string;
  endTime?: string;
  checkinOpenTime?: string;
  checkinCloseTime?: string;
  lateAfterTime?: string;
}

export const isValidHhmm = (value: string): boolean =>
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

/**
 * Schedule checks use minute offsets, so `09:00` and `16:20` compare correctly.
 * Overnight meetings are explicitly rejected: every time belongs to one WIB day.
 */
export function validateMeetingSchedule(
  input: MeetingScheduleInput,
  now = new Date()
): MeetingScheduleErrors {
  const errors: MeetingScheduleErrors = {};
  if (!isValidCalendarDate(input.date)) {
    errors.date = "Pilih tanggal kalender yang valid.";
  } else if (isPastJakartaDate(input.date, now)) {
    errors.date = "Tanggal pertemuan tidak boleh di masa lampau.";
  }

  const keys = [
    "startTime",
    "endTime",
    "checkinOpenTime",
    "checkinCloseTime",
    "lateAfterTime",
  ] as const;
  for (const key of keys) {
    if (!isValidHhmm(input[key])) {
      errors[key] = "Masukkan waktu valid dengan format 24 jam (00:00–23:59).";
    }
  }
  if (Object.keys(errors).length > 0) return errors;

  const minute = (value: string) =>
    Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const start = minute(input.startTime);
  const end = minute(input.endTime);
  const open = minute(input.checkinOpenTime);
  const close = minute(input.checkinCloseTime);
  const late = minute(input.lateAfterTime);

  if (end <= start) {
    errors.endTime =
      end === start
        ? "Waktu selesai harus setelah waktu mulai."
        : "Pertemuan lintas tengah malam belum didukung. Waktu selesai harus pada hari yang sama setelah waktu mulai.";
  }
  if (close <= open) {
    errors.checkinCloseTime =
      close === open
        ? "Check-in harus ditutup setelah dibuka."
        : "Check-in lintas tengah malam belum didukung.";
  } else if (close > end) {
    errors.checkinCloseTime = "Batas check-in tidak boleh melewati waktu selesai pertemuan.";
  }
  if (late < open || late > close) {
    errors.lateAfterTime =
      "Batas terlambat harus berada di antara waktu check-in dibuka dan ditutup.";
  }
  return errors;
}
