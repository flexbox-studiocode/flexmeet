import type jsQR from "jsqr";

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

async function createNativeDetector(): Promise<NativeBarcodeDetector | null> {
  if (typeof window === "undefined") return null;
  const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!Detector) return null;
  try {
    if (typeof Detector.getSupportedFormats === "function") {
      const formats = await Detector.getSupportedFormats();
      if (!formats.includes("qr_code")) return null;
    }
    return new Detector({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

// One canvas per scan. Uses native BarcodeDetector when available for fast
// hardware-assisted decoding, falling back to jsQR with inversion support
// (both standard light-background and dark-mode QR displays).
export async function createQrReader() {
  const [{ default: decode }, nativeDetector] = await Promise.all([
    import("jsqr") as Promise<{ default: typeof jsQR }>,
    createNativeDetector(),
  ]);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas unavailable");

  return async (source: HTMLVideoElement | HTMLImageElement): Promise<string | null> => {
    const video = source instanceof HTMLVideoElement;
    const width = video ? source.videoWidth : source.naturalWidth;
    const height = video ? source.videoHeight : source.naturalHeight;
    if (!width || !height) return null;

    if (nativeDetector) {
      try {
        const hits = await nativeDetector.detect(source);
        const value = hits.find((item) => item.rawValue?.trim())?.rawValue?.trim();
        if (value) return value;
      } catch {
        // Fall through to canvas + jsQR decoding.
      }
    }

    const scale = Math.min(1, (video ? 720 : 1536) / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    context.drawImage(source, 0, 0, w, h);
    return (
      decode(context.getImageData(0, 0, w, h).data, w, h, {
        inversionAttempts: "attemptBoth",
      })?.data.trim() || null
    );
  };
}

export async function readQrImage(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    const [read] = await Promise.all([createQrReader(), image.decode()]);
    return await read(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}
