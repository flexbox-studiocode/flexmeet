import type jsQR from "jsqr";

// One canvas per scan. Limiting the long edge keeps memory and CPU predictable
// even when a phone returns full-resolution photos or a 4K camera stream.
export async function createQrReader() {
  const { default: decode }: { default: typeof jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas unavailable");

  return (source: HTMLVideoElement | HTMLImageElement) => {
    const video = source instanceof HTMLVideoElement;
    const width = video ? source.videoWidth : source.naturalWidth;
    const height = video ? source.videoHeight : source.naturalHeight;
    if (!width || !height) return null;
    const scale = Math.min(1, (video ? 720 : 1536) / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    context.drawImage(source, 0, 0, w, h);
    return decode(context.getImageData(0, 0, w, h).data, w, h, {
      inversionAttempts: "dontInvert",
    })?.data.trim() || null;
  };
}

export async function readQrImage(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    const [read] = await Promise.all([createQrReader(), image.decode()]);
    return read(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}
