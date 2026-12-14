import { describe, expect, it } from "vitest";
import { ApiError, apiErrorMessage } from "@/lib/api/client";

describe("apiErrorMessage", () => {
  it("maps 401 to a session message", () => {
    expect(apiErrorMessage(new ApiError("Sesi tidak ditemukan.", 401))).toBe(
      "Sesi tidak valid, silakan login kembali."
    );
  });

  it("maps 403 to an access message", () => {
    expect(apiErrorMessage(new ApiError("Khusus admin.", 403))).toBe(
      "Akun tidak mempunyai hak akses."
    );
  });

  it("keeps the suspension copy for a suspended account", () => {
    expect(apiErrorMessage(new ApiError("SUSPENDED", 403, "SUSPENDED"))).toBe(
      "Akun kamu sedang ditangguhkan. Hubungi admin FlexBox."
    );
  });

  it("maps 409 to a conflict message", () => {
    expect(apiErrorMessage(new ApiError("dupe", 409))).toBe(
      "Data konflik. Muat ulang halaman lalu coba lagi."
    );
  });

  it("passes server validation copy through on 422", () => {
    expect(
      apiErrorMessage(
        new ApiError("Tanggal pertemuan tidak boleh di masa lampau.", 422)
      )
    ).toBe("Tanggal pertemuan tidak boleh di masa lampau.");
  });

  it("maps 429 to a rate-limit message", () => {
    expect(apiErrorMessage(new ApiError("slow down", 429))).toBe(
      "Terlalu banyak percobaan. Coba lagi sebentar lagi."
    );
  });

  it("maps 5xx to a server message", () => {
    expect(apiErrorMessage(new ApiError("boom", 500))).toBe(
      "Terjadi gangguan server. Coba lagi nanti."
    );
  });

  it("falls back to a plain Error message (mock mode)", () => {
    expect(apiErrorMessage(new Error("Pertemuan tidak ditemukan."))).toBe(
      "Pertemuan tidak ditemukan."
    );
  });

  it("has a generic fallback", () => {
    expect(apiErrorMessage(undefined)).toBe(
      "Terjadi kesalahan yang tidak diketahui."
    );
  });
});
