import { createObjectUrl, getMimeType, revokeObjectUrl, sanitizeFilename } from "./utils";
import {
  createCardCanvas,
  drawAvatar,
  drawBackground,
  drawDecorativeElements,
  drawRoundedRect,
  drawShadow,
  drawTextBlock,
  fitText,
  loadImage,
  validateCanvasDimensions,
} from "./canvas";
import type {
  CardDimensions,
  CardExportOptions,
  ExportFormat,
  BlobResult,
  ExportProgress,
  PdfPageSize,
} from "./types";

export {
  createCardCanvas,
  drawAvatar,
  drawBackground,
  drawDecorativeElements,
  drawRoundedRect,
  drawShadow,
  drawTextBlock,
  fitText,
  loadImage,
  validateCanvasDimensions,
};

/** ID-1 physical card size in PDF points (1pt = 0.3528mm). */
export const PDF_PAGE_ID1 = { width: 242.65, height: 153.01 };
/** ID-1 physical card size in millimetres (ISO/IEC 7810). */
export const ID1_MM = { width: 85.6, height: 53.98 };
/** ID-1 physical card size in pixels at 300 DPI (print quality). */
export const ID1_PX_300 = { width: 1011, height: 638 };

let progressListeners: ((progress: ExportProgress) => void)[] = [];

export function onExportProgress(
  callback: (progress: ExportProgress) => void
): () => void {
  progressListeners.push(callback);
  return () => {
    progressListeners = progressListeners.filter((cb) => cb !== callback);
  };
}

function notifyProgress(progress: ExportProgress): void {
  for (const listener of progressListeners) {
    listener(progress);
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Creates a valid SVG from an image data URL. The embedded image is
 * referenced only through the data URL: no scripts, no external resources.
 */
export function svgFromDataUrl(
  dataUrl: string,
  width: number,
  height: number
): string {
  if (!dataUrl.startsWith("data:image/")) {
    throw new Error("SVG hanya menerima data URL gambar yang tersemat");
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <image href="${escapeXml(dataUrl)}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"/>
</svg>`;
}

export interface SvgElement {
  type: "rect" | "circle" | "text" | "image" | "line" | "path";
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  radius?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: string;
  opacity?: number;
  textAnchor?: "start" | "middle" | "end";
  href?: string;
  d?: string;
  clipId?: string;
}

/**
 * Builds a true vector SVG from structured drawing elements. Text stays as
 * real, selectable `<text>` elements. No scripts, no external resources.
 */
export function buildSvgCard(
  width: number,
  height: number,
  elements: SvgElement[]
): string {
  const body = elements.map((el) => {
    const opacity = el.opacity !== undefined ? ` opacity="${el.opacity}"` : "";
    const clip = el.clipId ? ` clip-path="url(#${el.clipId})"` : "";
    switch (el.type) {
      case "rect":
        return `<rect x="${el.x ?? 0}" y="${el.y ?? 0}" width="${
          el.width ?? 0
        }" height="${el.height ?? 0}"${
          el.radius ? ` rx="${el.radius}" ry="${el.radius}"` : ""
        } fill="${el.fill ?? "none"}" stroke="${
          el.stroke ?? "none"
        }" stroke-width="${el.strokeWidth ?? 0}"${clip}${opacity}/>`;
      case "circle":
        return `<circle cx="${el.x ?? 0}" cy="${el.y ?? 0}" r="${
          el.width ?? 0
        }" fill="${el.fill ?? "none"}" stroke="${
          el.stroke ?? "none"
        }" stroke-width="${el.strokeWidth ?? 0}"${clip}${opacity}/>`;
      case "text":
        return `<text x="${el.x ?? 0}" y="${el.y ?? 0}" font-size="${
          el.fontSize ?? 12
        }" font-family="${el.fontFamily ?? "sans-serif"}" font-weight="${
          el.fontWeight ?? "normal"
        }" fill="${el.fill ?? "#000"}" text-anchor="${
          el.textAnchor ?? "start"
        }"${opacity}>${escapeXml(el.text ?? "")}</text>`;
      case "image":
        return `<image href="${escapeXml(el.href ?? "")}" x="${el.x ?? 0}" y="${
          el.y ?? 0
        }" width="${el.width ?? 0}" height="${el.height ?? 0}"${clip}${opacity}/>`;
      case "line":
        return `<line x1="${el.x ?? 0}" y1="${el.y ?? 0}" x2="${
          el.width ?? 0
        }" y2="${el.height ?? 0}" stroke="${el.stroke ?? "#000"}" stroke-width="${
          el.strokeWidth ?? 1
        }"${opacity}/>`;
      case "path":
        return `<path d="${escapeXml(el.d ?? "")}" fill="${
          el.fill ?? "none"
        }" stroke="${el.stroke ?? "none"}" stroke-width="${
          el.strokeWidth ?? 0
        }"${clip}${opacity}/>`;
      default:
        return "";
    }
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
${body.join("\n")}
</svg>`;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Gagal membuat ${mimeType} dari canvas`));
      },
      mimeType,
      quality
    );
  });
}

function buildPdf(
  jpegBytes: number[],
  imageWidth: number,
  imageHeight: number,
  pageWidth: number,
  pageHeight: number
): Uint8Array {
  const ascii = (s: string) => {
    const out: number[] = [];
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff);
    return out;
  };

  const objects: number[][] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const push = (bytes: number[]) => {
    offsets.push(cursor);
    objects.push(bytes);
    cursor += bytes.length;
  };

  // 1: Catalog
  push(
    ascii(
      "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
    )
  );
  // 2: Pages
  push(ascii("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"));
  // 3: Page
  push(
    ascii(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(
        2
      )} ${pageHeight.toFixed(
        2
      )}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
    )
  );
  // 4: XObject image (JPEG / DCTDecode)
  const imgHeader = ascii(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  const imgFooter = ascii("\nendstream\nendobj\n");
  // Content stream: scale image to fill the page
  const content = `q\n${pageWidth.toFixed(2)} 0 0 ${pageHeight.toFixed(
    2
  )} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = ascii(content);
  const contentHeader = ascii(
    `5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`
  );
  const contentFooter = ascii("\nendstream\nendobj\n");

  offsets.push(cursor);
  const imgObj = [...imgHeader, ...jpegBytes, ...imgFooter];
  objects.push(imgObj);
  cursor += imgObj.length;

  offsets.push(cursor);
  const contentObj = [...contentHeader, ...contentBytes, ...contentFooter];
  objects.push(contentObj);
  cursor += contentObj.length;

  const header = ascii("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  const xrefOffset = header.length + cursor;

  const xrefLines: string[] = [];
  xrefLines.push("xref\n0 6\n");
  xrefLines.push("0000000000 65535 f \n");
  for (let i = 0; i < objects.length; i++) {
    const off = header.length + offsets[i];
    xrefLines.push(`${String(off).padStart(10, "0")} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const xrefBytes = ascii(xrefLines.join("") + trailer);

  const all = [...header, ...objects.flat(), ...xrefBytes];
  return new Uint8Array(all);
}

function canvasToPdf(canvas: HTMLCanvasElement, pageSize?: PdfPageSize): Blob {
  const imageWidth = canvas.width;
  const imageHeight = canvas.height;
  // Default page: canvas pixels at 96 DPI converted to points.
  const pageW = pageSize?.width ?? (imageWidth * 72) / 96;
  const pageH = pageSize?.height ?? (imageHeight * 72) / 96;

  const jpegUrl = canvas.toDataURL("image/jpeg", 0.92);
  const base64 = jpegUrl.split(",")[1] ?? "";
  const binary = atob(base64);
  const bytes: number[] = new Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  const pdf = buildPdf(bytes, imageWidth, imageHeight, pageW, pageH);
  return new Blob([pdf.buffer as ArrayBuffer], { type: "application/pdf" });
}

/**
 * Exports the canvas as a blob in the requested format.
 * Returns the blob, mime type, and a live object URL. The caller must revoke
 * the URL once the download completes (use `revokeExportUrl`).
 */
export async function exportCanvasAsBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  options: { pdfPageSize?: PdfPageSize } = {}
): Promise<BlobResult> {
  const mimeType = getMimeType(format);
  let blob: Blob;

  switch (format) {
    case "png":
      blob = await canvasToBlob(canvas, "image/png");
      break;
    case "jpeg":
      blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
      break;
    case "webp":
      blob = await canvasToBlob(canvas, "image/webp", 0.92);
      break;
    case "svg": {
      const dataUrl = canvas.toDataURL("image/png");
      blob = new Blob([svgFromDataUrl(dataUrl, canvas.width, canvas.height)], {
        type: "image/svg+xml;charset=utf-8",
      });
      break;
    }
    case "pdf":
      blob = canvasToPdf(canvas, options.pdfPageSize);
      break;
    default:
      throw new Error(`Format export tidak didukung: ${String(format)}`);
  }

  const url = createObjectUrl(blob);
  return { blob, mimeType, url };
}

export function revokeExportUrl(result: BlobResult): void {
  if (result.url) revokeObjectUrl(result.url);
}

export function getCanvasDimensions(
  canvas: HTMLCanvasElement,
  scale = 1
): CardDimensions {
  return {
    width: canvas.width / scale,
    height: canvas.height / scale,
    pixelRatio: scale,
  };
}

export function validateExportOptions(
  options: Partial<CardExportOptions>
): { valid: boolean; error?: string } {
  if (!options.format) {
    return { valid: false, error: "Format export wajib ditentukan" };
  }
  const validFormats: ExportFormat[] = ["png", "jpeg", "webp", "svg", "pdf"];
  if (!validFormats.includes(options.format)) {
    return {
      valid: false,
      error: `Format "${options.format}" tidak didukung. Gunakan: ${validFormats.join(", ")}`,
    };
  }
  if (!options.filename || options.filename.trim().length === 0) {
    return { valid: false, error: "Nama file wajib diisi" };
  }
  return { valid: true };
}

/**
 * Main export entry point: validates, exports the canvas, and returns the
 * blob result. The caller is responsible for `revokeExportUrl` after use.
 */
export async function exportCard(
  canvas: HTMLCanvasElement,
  options: CardExportOptions & {
    onProgress?: (progress: ExportProgress) => void;
  }
): Promise<BlobResult> {
  const validation = validateExportOptions(options);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  notifyProgress({ loaded: 0, total: 100, percentage: 0, running: true });
  if (options.onProgress) {
    options.onProgress({ loaded: 0, total: 100, percentage: 0, running: true });
  }

  try {
    const result = await exportCanvasAsBlob(canvas, options.format, {
      pdfPageSize: options.pdfPageSize,
    });
    const done: ExportProgress = {
      loaded: 100,
      total: 100,
      percentage: 100,
      running: false,
    };
    notifyProgress(done);
    if (options.onProgress) options.onProgress(done);
    return result;
  } catch (err) {
    notifyProgress({ loaded: 0, total: 100, percentage: 100, running: false });
    throw err;
  }
}

/**
 * Triggers a browser download for a blob, then revokes the object URL.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = createObjectUrl(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    revokeObjectUrl(url);
    link.remove();
  }, 100);
}

export function idCardFileName(name: string, format: string): string {
  return `kartu-anggota-${sanitizeFilename(name)}.${format}`;
}

export function streakCardFileName(name: string, format: string): string {
  return `streak-flexmeet-${sanitizeFilename(name)}.${format}`;
}