/**
 * Production HTTP client scaffold for backend integration.
 *
 * When NEXT_PUBLIC_USE_MOCK_API=false, FlexMeetApiService delegates to this client.
 * Backend developer should implement the endpoints documented in `.docs/FRONTEND_API_CONTRACTS.md`.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "/api";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Human copy for a failed request. 4xx validation messages come from the
 * server (already Indonesian and actionable); everything else is mapped so the
 * UI never prints a status code or an internal stack.
 */
export function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    // Domain codes carry a precise, actionable server message. Keep it instead
    // of flattening every 409 into one generic sentence: a closed session, a
    // cancelled meeting and a duplicate check-in need different user copy.
    switch (err.code) {
      case "SESSION_CLOSED":
        return "Sesi absensi sudah ditutup. Check-in tidak lagi tersedia.";
      case "SESSION_NOT_OPEN":
        return "Sesi absensi belum dibuka. Tunggu admin membuka absensi.";
      case "SESSION_MISMATCH":
        return "Kode ini bukan untuk pertemuan tersebut.";
      case "TOKEN_EXPIRED":
        return "QR atau token sudah kedaluwarsa. Minta kode terbaru ke admin.";
      case "TOKEN_INVALID":
        return "Token tidak cocok. Periksa kembali kode dari admin pertemuan.";
      case "ALREADY_CHECKED_IN":
        return "Kamu sudah tercatat check-in untuk pertemuan ini.";
      case "NOT_PARTICIPANT":
        return "Kamu bukan peserta pertemuan ini.";
      case "MEETING_NOT_OPENABLE":
        return "Pertemuan yang sudah selesai atau dibatalkan tidak dapat dibuka sesi absensinya.";
      case "RATE_LIMITED":
        return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
      default:
        break;
    }
    switch (err.status) {
      case 401:
        return "Sesi tidak valid, silakan login kembali.";
      case 403:
        return err.code === "SUSPENDED"
          ? "Akun kamu sedang ditangguhkan. Hubungi admin FlexBox."
          : "Akun tidak mempunyai hak akses.";
      case 409:
        return err.code
          ? err.message
          : "Data konflik. Muat ulang halaman lalu coba lagi.";
      case 422:
        return err.message;
      case 429:
        return "Terlalu banyak percobaan. Coba lagi sebentar lagi.";
      default:
        return err.status >= 500
          ? "Terjadi gangguan server. Coba lagi nanti."
          : err.message;
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return "Terjadi kesalahan yang tidak diketahui.";
}

export type BootstrapErrorKind = "none" | "guest" | "server";

export function classifyBootstrapError(err: unknown): BootstrapErrorKind {
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? (err as { status?: number }).status
      : undefined;
  if (status === 401 || status === 403) return "guest";
  if (typeof status === "number" && status >= 500) return "server";
  // No HTTP status at all (network down, DNS failure, etc.) counts as server error.
  if (status === undefined) return "server";
  return "none";
}

function getAuthTokenFromStorage(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const token = sessionStorage.getItem("flexmeet_bearer_token_v1");
    return token ?? null;
  } catch {
    return null;
  }
}

/** Authenticated requests, including protected binary downloads. */
export async function apiResponse(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = getAuthTokenFromStorage();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  // Better Auth signs a new session on login/activation and exposes its token
  // here. sessionStorage is tab-scoped: another tab cannot read or overwrite it.
  const issuedToken = res.headers.get("set-auth-token");
  if (issuedToken && typeof window !== "undefined") {
    try {
      sessionStorage.setItem("flexmeet_bearer_token_v1", issuedToken);
    } catch {
      // Storage may be disabled. The next authenticated request will fail closed.
    }
  }

  // Handle HTTP error responses (4xx, 5xx) — parse error body if available
  if (!res.ok) {
    let message = "Terjadi kesalahan saat menghubungi server.";
    let code: string | undefined;
    // Try to parse JSON error body; some endpoints return HTML/plain text instead
    let jsonBody: unknown;
    try {
      jsonBody = await res.json();
    } catch {
      // Non-JSON response (HTML, plain text, empty) — fall through
      jsonBody = null;
    }
    if (typeof jsonBody === "object" && jsonBody !== null) {
      const body = jsonBody as { message?: string; code?: string };
      if (body.message) message = body.message;
      if (body.code) code = body.code;
    } else if (jsonBody !== null && jsonBody !== undefined) {
      // Non-object body (string, number); include as message
      message = String(jsonBody);
    }
    // 200 with no JSON body is NOT an error — handled below
    throw new ApiError(message, res.status, code);
  }

  return res;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await apiResponse(path, init);

  // HTTP 204 No Content — considered successful, return undefined
  if (res.status === 204) {
    return undefined as T;
  }

  // Some servers omit Content-Length on an empty response; try to read the
  // body as text first so we can distinguish "empty" from "JSON" without
  // relying on a header that may be absent.
  let text: string;
  try {
    text = await res.text();
  } catch {
    return undefined as T;
  }
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    // Response claimed OK but body is not valid JSON. Return undefined;
    // upstream can decide how to treat it.
    return undefined as T;
  }
}
