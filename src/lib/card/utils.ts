export type ExportMimeFormat = "png" | "jpeg" | "webp" | "svg" | "pdf";

/**
 * Strips path separators, quotes, dots and other unsafe characters from a
 * filename, collapses repeats and lowercases it. Never returns an empty
 * string (falls back to "kartu").
 */
export function sanitizeFilename(filename: string): string {
  const safe = filename
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-._]+|[-._]+$/g, "")
    .toLowerCase();
  return safe.length > 0 ? safe : "kartu";
}

export function getMimeType(format: ExportMimeFormat): string {
  switch (format) {
    case "png":
      return "image/png";
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "svg":
      return "image/svg+xml";
    case "pdf":
      return "application/pdf";
    default:
      return "application/octet-stream";
  }
}

export function createObjectUrl(blob: Blob): string {
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    try {
      return URL.createObjectURL(blob);
    } catch {
      return "";
    }
  }
  return "";
}

export function revokeObjectUrl(url: string): void {
  if (
    url &&
    typeof URL !== "undefined" &&
    typeof URL.revokeObjectURL === "function"
  ) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke failures; the URL is already unusable.
    }
  }
}