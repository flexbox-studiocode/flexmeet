/** Domain errors surfaced as structured JSON to the client. */
export class AppError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

export const Errors = {
  unauthorized: () => new AppError("UNAUTHORIZED", "Sesi tidak ditemukan.", 401),
  forbidden: (msg = "Akses ditolak.") => new AppError("FORBIDDEN", msg, 403),
  // The check-in screens compare err.message to the machine code, so the
  // message mirrors the code here. Client surfaces its own copy for users.
  suspended: () => new AppError("SUSPENDED", "SUSPENDED", 403),
  notFound: (msg = "Data tidak ditemukan.") =>
    new AppError("NOT_FOUND", msg, 404),
  validation: (msg: string) => new AppError("VALIDATION_ERROR", msg, 422),
  pastDate: () =>
    new AppError(
      "PAST_DATE_NOT_ALLOWED",
      "Tanggal pertemuan tidak boleh di masa lampau.",
      422
    ),
  invalidDateRange: () =>
    new AppError(
      "INVALID_DATE_RANGE",
      "Tanggal akhir harus sama dengan atau setelah tanggal mulai.",
      422
    ),
  conflict: (code: string, msg: string) => new AppError(code, msg, 409),
};
