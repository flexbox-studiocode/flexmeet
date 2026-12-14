import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { AppError } from "@/server/errors";

/** Private evidence storage — intentionally outside `public/`. */
export const EVIDENCE_DIR =
  process.env.UPLOAD_DIR || path.join(process.cwd(), ".data", "evidence");

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED: Record<string, { ext: string; magic: number[] }> = {
  "image/jpeg": { ext: "jpg", magic: [0xff, 0xd8, 0xff] },
  "image/png": { ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  "image/webp": { ext: "webp", magic: [0x52, 0x49, 0x46, 0x46] },
};

function matchesMagic(buffer: Buffer, mime: string): boolean {
  const spec = ALLOWED[mime];
  if (!spec) return false;
  if (buffer.length < spec.magic.length) return false;
  for (let i = 0; i < spec.magic.length; i += 1) {
    if (buffer[i] !== spec.magic[i]) return false;
  }
  // WebP: bytes 0..3 == "RIFF" and 8..11 == "WEBP"
  if (mime === "image/webp") {
    return buffer.length >= 12 && buffer.toString("ascii", 8, 12) === "WEBP";
  }
  return true;
}

export interface StoredEvidence {
  storedName: string;
  mimeType: string;
  size: number;
}

/**
 * Decode a `data:` URL produced by the browser preview, validate it, and write
 * it to private storage under a random name.
 */
export async function saveEvidenceFromDataUrl(
  dataUrl: string | null | undefined
): Promise<StoredEvidence | null> {
  if (!dataUrl) return null;
  if (!dataUrl.startsWith("data:")) {
    throw new AppError("VALIDATION_ERROR", "Format bukti tidak didukung.", 422);
  }
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) {
    throw new AppError("VALIDATION_ERROR", "Format bukti tidak didukung.", 422);
  }
  const mime = match[1];
  const spec = ALLOWED[mime];
  if (!spec) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Format foto harus JPEG, PNG, atau WebP.",
      422
    );
  }
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0) {
    throw new AppError("VALIDATION_ERROR", "Berkas bukti kosong.", 422);
  }
  if (buffer.length > MAX_BYTES) {
    throw new AppError("VALIDATION_ERROR", "Ukuran foto maksimal 5 MB.", 422);
  }
  if (!matchesMagic(buffer, mime)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Isi berkas tidak cocok dengan format gambar.",
      422
    );
  }

  await mkdir(EVIDENCE_DIR, { recursive: true });
  const storedName = `${randomUUID()}.${spec.ext}`;
  await writeFile(path.join(EVIDENCE_DIR, storedName), buffer);

  return { storedName, mimeType: mime, size: buffer.length };
}

const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export async function readEvidence(
  storedName: string
): Promise<{ buffer: Buffer; mimeType: string }> {
  // Guard against path traversal: only a basename we created is allowed.
  const safe = path.basename(storedName);
  if (safe !== storedName) {
    throw new AppError("NOT_FOUND", "Bukti tidak ditemukan.", 404);
  }
  const buffer = await readFile(path.join(EVIDENCE_DIR, safe));
  const ext = safe.split(".").pop() ?? "";
  return { buffer, mimeType: EXT_MIME[ext] ?? "application/octet-stream" };
}

/** Hapus berkas bukti/avatar. Tertangkap ENOENT agar idempoten (best-effort). */
export async function deleteEvidence(storedName: string): Promise<void> {
  const safe = path.basename(storedName);
  if (safe !== storedName) {
    throw new AppError("NOT_FOUND", "Bukti tidak ditemukan.", 404);
  }
  try {
    await unlink(path.join(EVIDENCE_DIR, safe));
  } catch (err) {
    const e = err as NodeJS.ErrnoException;
    if (e.code !== "ENOENT") throw e;
  }
}
