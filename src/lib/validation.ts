import { z } from "zod";
import { isValidCalendarDate } from "@/lib/datetime";

export const loginSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  password: z.string().min(6, "Kata sandi minimal 6 karakter."),
});

export const activateSchema = z
  .object({
    email: z.string().trim().email("Email tidak valid."),
    password: z.string().min(8, "Kata sandi baru minimal 8 karakter."),
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi."),
    newPassword: z.string().min(8, "Kata sandi baru minimal 8 karakter."),
    confirmNewPassword: z.string().min(1, "Ulangi kata sandi baru."),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Konfirmasi kata sandi baru tidak cocok.",
    path: ["confirmNewPassword"],
  });

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Nama lengkap minimal 2 karakter."),
  email: z.string().trim().email("Format email tidak valid."),
});

export const tokenCheckinSchema = z.object({
  token: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .refine(
      (v) => v.length >= 6 && v.length <= 12,
      "Masukkan 6 sampai 12 digit token cadangan."
    ),
});

/** A date field that is absent in the other request mode is an empty string. */
const optionalDateField = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v : undefined))
  .refine(
    (v) => v === undefined || isValidCalendarDate(v),
    "Tanggal tidak valid."
  );

export const leaveRequestSchema = z
  .object({
    requestType: z.enum(["meeting", "period"]).optional(),
    meetingId: z.string().min(1, "Pilih pertemuan terlebih dahulu.").optional(),
    startDate: optionalDateField,
    endDate: optionalDateField,
    reason: z.string().trim().min(4, "Alasan wajib diisi (minimal 4 karakter)."),
    description: z.string().trim().max(500, "Maksimal 500 karakter.").optional(),
  })
  .superRefine((dto, ctx) => {
    const requestType = dto.requestType ?? "meeting";
    if (requestType === "meeting") {
      if (!dto.meetingId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["meetingId"],
          message: "Pilih pertemuan terlebih dahulu.",
        });
      }
      return;
    }
    if (!dto.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startDate"],
        message: "Tanggal mulai wajib diisi.",
      });
    }
    if (!dto.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "Tanggal selesai wajib diisi.",
      });
    }
    if (dto.startDate && dto.endDate && dto.endDate < dto.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
      });
    }
  });

export const memberCodeSchema = z
  .string()
  .trim()
  .min(3, "Kode anggota minimal 3 karakter.")
  .max(24, "Kode anggota maksimal 24 karakter.")
  .regex(/^[A-Za-z0-9-]+$/, "Kode anggota hanya boleh berisi huruf, angka, dan tanda hubung.");

export const provisionModeSchema = z.enum(["invite", "direct"]);

/**
 * Transform nilai form: string kosong (atau hanya spasi) menjadi `undefined`
 * agar field opsional tidak dianggap terisi. Dipakai `setValueAs` di halaman
 * admin anggota, bukan untuk melonggarkan skema API.
 */
export function emptyToUndefined<T>(value: T): T | undefined {
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
}

export const createMemberSchema = z
  .object({
    name: z.string().trim().min(2, "Nama lengkap wajib diisi."),
    email: z.string().trim().email("Masukkan alamat email yang valid."),
    memberCode: z.string().trim().max(24, "Maksimal 24 karakter.").optional(),
    password: z.string().min(8, "Kata sandi minimal 8 karakter.").optional(),
    // Opsional: tanpa provisionMode, alur undangan tetap berjalan. Default
    // diselesaikan di route; `.default()` di tingkat schema akan merusak
    // pengetikan useForm/zodResolver di halaman anggota admin.
    provisionMode: provisionModeSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.provisionMode === "direct" && !data.password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: "Kata sandi wajib diisi untuk pembuatan akun langsung.",
      });
    }
    // Kode anggota hanya boleh absen (undefined) atau berisi nilai sah:
    // minimal 3 karakter setelah trim dan hanya huruf, angka, tanda hubung.
    if (data.memberCode !== undefined) {
      const memberCode = memberCodeSchema.safeParse(data.memberCode);
      if (!memberCode.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["memberCode"],
          message: memberCode.error.issues[0]?.message ?? "Kode anggota tidak valid.",
        });
      }
    }
  });

export const createMeetingSchema = z.object({
  title: z.string().trim().min(3, "Nama pertemuan minimal 3 karakter."),
  description: z.string().trim().max(400).optional(),
  location: z.string().trim().max(120).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal pertemuan."),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  checkinOpenTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  checkinCloseTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  lateAfterTime: z.string().regex(/^\d{2}:\d{2}$/, "Format waktu HH:MM."),
  countsForStreak: z.boolean(),
});

export const correctionSchema = z.object({
  status: z.enum(["present", "late", "excused", "pending_review", "absent"]),
  reason: z
    .string()
    .trim()
    .min(5, "Alasan koreksi wajib diisi (minimal 5 karakter)."),
});


