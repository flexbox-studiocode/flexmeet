"use client";

import QRCode from "qrcode";

/**
 * QR export helpers for the attendance control screen.
 *
 * High-resolution output (1024px) so a printed QR survives at A4 size, white
 * background, FlexBox navy modules, and a generous quiet zone. PDF is built by
 * hand (single page, one JPEG XObject + Helvetica text) so we do not pull in a
 * heavy PDF dependency for one static document.
 */

const NAVY = "#162644";
const WHITE = "#ffffff";

interface QrOptions {
  /** Rendered pixel size of the QR bitmap (square). */
  size?: number;
  /** Quiet-zone margin in QR modules. 4 is the spec minimum. */
  margin?: number;
}

export async function qrPngDataUrl(value: string, opts: QrOptions = {}): Promise<string> {
  return QRCode.toDataURL(value, {
    type: "image/png",
    errorCorrectionLevel: "M",
    margin: opts.margin ?? 4,
    width: opts.size ?? 1024,
    color: { dark: NAVY, light: WHITE },
  });
}

export async function qrJpegDataUrl(value: string, opts: QrOptions = {}): Promise<string> {
  return QRCode.toDataURL(value, {
    type: "image/jpeg",
    errorCorrectionLevel: "M",
    margin: opts.margin ?? 4,
    width: opts.size ?? 1024,
    rendererOpts: { quality: 0.95 },
    color: { dark: NAVY, light: WHITE },
  });
}

function dataUrlToBytes(dataUrl: string): Uint8Array<ArrayBuffer> {
  const base64 = dataUrl.split(",")[1] ?? "";
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Read width/height from a JPEG's Start-Of-Frame marker. */
function jpegSize(bytes: Uint8Array): { width: number; height: number } {
  let i = 2;
  while (i < bytes.length - 9) {
    if (bytes[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = bytes[i + 1];
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      return { width, height };
    }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    i += 2 + len;
  }
  // Fallback: assume square.
  return { width: 1024, height: 1024 };
}

/** Normalize Unicode punctuation and escape text for PDF Type1 Helvetica strings. */
function pdfEscape(text: string): string {
  return text
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00b7/g, " - ")
    .replace(/\u2026/g, "...")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

export interface QrPdfMeta {
  title: string;
  /** e.g. "Selasa, 15 Des 2026 · 09.00–10.00 WIB" */
  schedule: string;
  /** e.g. "QR berlaku sampai 09.20 WIB" */
  validity: string;
}

/**
 * Build a single-page A4 PDF containing the QR and meeting metadata.
 * The raw QR/token secret is never printed as text — only the scannable image.
 */
export function buildQrPdf(jpeg: Uint8Array, meta: QrPdfMeta): Uint8Array<ArrayBuffer> {
  const { width: pxW, height: pxH } = jpegSize(jpeg);
  const pageW = 595;
  const pageH = 842;

  // Draw QR as a 400pt square, centered horizontally.
  const qrSize = 400;
  const qrX = (pageW - qrSize) / 2;
  const qrY = 300; // bottom-left corner of the image placement

  const content =
    `BT /F1 20 Tf 60 ${pageH - 90} Td (${pdfEscape(meta.title)}) Tj ET\n` +
    `BT /F1 12 Tf 60 ${pageH - 115} Td (${pdfEscape(meta.schedule)}) Tj ET\n` +
    `BT /F1 11 Tf 60 ${pageH - 135} Td (${pdfEscape(meta.validity)}) Tj ET\n` +
    `q ${qrSize} 0 0 ${qrSize} ${qrX} ${qrY} cm /Im0 Do Q\n` +
    `BT /F1 10 Tf 60 200 Td (Tunjukkan QR ini ke kamera untuk check-in.) Tj ET\n` +
    `BT /F1 10 Tf 60 185 Td (Jangan bagikan gambar ini ke orang di luar pertemuan.) Tj ET\n`;
  const contentBytes = asciiBytes(content);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === "string" ? asciiBytes(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const pushObj = (header: string, body: Uint8Array | string, tail = "\nendobj\n") => {
    offsets.push(length);
    push(header);
    push(body);
    push(tail);
  };

  push("%PDF-1.4\n");
  pushObj("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\n", "", "endobj\n");
  pushObj("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n", "", "endobj\n");
  pushObj(
    "3 0 obj\n<< /Type /Page /Parent 2 0 R " +
      `/MediaBox [0 0 ${pageW} ${pageH}] ` +
      "/Resources << /XObject << /Im0 4 0 R >> /Font << /F1 5 0 R >> >> " +
      "/Contents 6 0 R >>\n",
    "",
    "endobj\n"
  );

  // Image object (raw JPEG stream).
  offsets.push(length);
  push(
    "4 0 obj\n" +
      `<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\n` +
      "stream\n"
  );
  push(jpeg);
  push("\nendstream\nendobj\n");

  pushObj(
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\n",
    "",
    "endobj\n"
  );

  pushObj(
    `6 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`,
    contentBytes,
    "\nendstream\nendobj\n"
  );

  const xrefStart = length;
  let xref = "xref\n0 7\n0000000000 65535 f \n";
  for (const offset of offsets) {
    xref += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n${xrefStart}\n%%EOF`);

  const total = new Uint8Array(length);
  let pos = 0;
  for (const chunk of chunks) {
    total.set(chunk, pos);
    pos += chunk.length;
  }
  return total;
}

function triggerDownload(bytes: BlobPart, filename: string, mime: string) {
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadQrPng(value: string, filename: string): Promise<void> {
  const dataUrl = await qrPngDataUrl(value);
  triggerDownload(dataUrlToBytes(dataUrl), filename.endsWith(".png") ? filename : `${filename}.png`, "image/png");
}

export async function downloadQrJpg(value: string, filename: string): Promise<void> {
  const dataUrl = await qrJpegDataUrl(value);
  triggerDownload(dataUrlToBytes(dataUrl), filename.endsWith(".jpg") ? filename : `${filename}.jpg`, "image/jpeg");
}

export async function downloadQrPdf(
  value: string,
  filename: string,
  meta: QrPdfMeta
): Promise<void> {
  const dataUrl = await qrJpegDataUrl(value, { size: 1200 });
  const jpeg = dataUrlToBytes(dataUrl);
  const pdf = buildQrPdf(jpeg, meta);
  triggerDownload(pdf, filename.endsWith(".pdf") ? filename : `${filename}.pdf`, "application/pdf");
}
