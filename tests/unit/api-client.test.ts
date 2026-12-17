import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiErrorMessage, apiRequest, apiResponse } from "@/lib/api/client";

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

  it("maps 400 to a message (token length mismatch)", () => {
    expect(apiErrorMessage(new ApiError("Token tidak cocok.", 400))).toBe(
      "Token tidak cocok."
    );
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

describe("apiRequest body handling", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function stubFetch(response: Response) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
  }

  it("sends the tab credential and leaves a binary export readable", async () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("sessionStorage", { getItem: () => "tab-token" });
    const data = new Uint8Array([80, 75, 3, 4, 255]);
    stubFetch(new Response(data));
    const response = await apiResponse("/admin/reports/attendance/export");
    expect(fetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: "Bearer tab-token" }),
    }));
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(data);
  });

  it("returns parsed JSON on 200 with a body", async () => {
    stubFetch(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    await expect(apiRequest<{ ok: boolean }>("/x")).resolves.toEqual({ ok: true });
  });

  it("treats a 200 with an empty body as a successful no-content call (logout)", async () => {
    // Regression: sign-out returns HTTP 200 with an empty body. The old client
    // called res.json() unconditionally and threw SyntaxError: Unexpected end
    // of JSON input, which surfaced during logout.
    stubFetch(new Response(null, { status: 200 }));
    await expect(apiRequest<void>("/auth/sign-out", { method: "POST" })).resolves.toBeUndefined();
  });

  it("treats 204 No Content as success", async () => {
    stubFetch(new Response(null, { status: 204 }));
    await expect(apiRequest("/x")).resolves.toBeUndefined();
  });

  it("treats a 200 non-JSON body as success with undefined", async () => {
    stubFetch(
      new Response("<html>ok</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      })
    );
    await expect(apiRequest("/x")).resolves.toBeUndefined();
  });

  it("throws ApiError with server message/code on JSON error bodies", async () => {
    stubFetch(
      new Response(JSON.stringify({ message: "Nope", code: "FORBIDDEN" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      })
    );
    await expect(apiRequest("/x")).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      code: "FORBIDDEN",
      message: "Nope",
    });
  });

  it("throws ApiError with a generic message on non-JSON error bodies", async () => {
    stubFetch(new Response("<html>502</html>", { status: 502 }));
    await expect(apiRequest("/x")).rejects.toBeInstanceOf(ApiError);
  });
});
