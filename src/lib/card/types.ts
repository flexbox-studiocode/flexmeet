export interface CardDimensions {
  width: number;
  height: number;
  pixelRatio: number;
}

export type ExportFormat = "png" | "jpeg" | "webp" | "svg" | "pdf";

export interface PdfPageSize {
  /** Width in PDF points (1pt = 1/72 inch). */
  width: number;
  /** Height in PDF points (1pt = 1/72 inch). */
  height: number;
}

export interface CardExportOptions {
  format: ExportFormat;
  filename: string;
  scale?: number;
  /** Physical page size in points; defaults to canvas pixels at 96 DPI. */
  pdfPageSize?: PdfPageSize;
}

export interface BlobResult {
  blob: Blob;
  mimeType: string;
  url: string;
}

export interface ExportProgress {
  loaded: number;
  total: number;
  percentage: number;
  running: boolean;
}