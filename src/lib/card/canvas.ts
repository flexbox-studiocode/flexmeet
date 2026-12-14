/**
 * Canvas drawing helpers for the FlexMeet card export engine.
 * Reusable primitives shared by the FlexBox Member Identity Card and the
 * FlexMeet Streak Achievement Card.
 */

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill?: string,
  stroke?: string,
  strokeWidth = 1
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, r);
  ctx.closePath();

  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeWidth;
    ctx.stroke();
  }
}

export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  initialSize: number,
  minSize = 12
): number {
  for (let size = initialSize; size >= minSize; size -= 1) {
    ctx.font = `${size}px sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  return minSize;
}

export function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): void {
  const words = text.trim().split(/\s+/);
  let line = "";
  let lineY = y;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      ctx.fillText(line, x, lineY);
      line = word;
      lineY += lineHeight;
    } else line = next;
  }
  if (line) ctx.fillText(line, x, lineY);
}

function drawInitialsPlaceholder(
  ctx: CanvasRenderingContext2D,
  initials: string,
  x: number,
  y: number,
  size: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#2052a0";
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${Math.round(size * 0.36)}px sans-serif`;
  ctx.fillText(initials, x + size / 2, y + size / 2);
  ctx.restore();
}

export function drawAvatar(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource | null,
  initials: string,
  x: number,
  y: number,
  size: number
): void {
  if (!image) {
    drawInitialsPlaceholder(ctx, initials, x, y, size);
    return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(image, x, y, size, size);
  ctx.restore();
}

/**
 * Loads an image from a URL with CORS handling. Rejects on failure so the
 * caller can fall back gracefully (initial placeholder, no avatar, etc.).
 */
export function loadImage(
  src: string,
  options: { crossOrigin?: "anonymous" | "use-credentials" } = {}
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = options.crossOrigin ?? "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat gambar: ${src}`));
    img.src = src;
  });
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fromColor: string = "#1e4a9e",
  toColor: string = "#183a71"
): void {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, fromColor);
  gradient.addColorStop(1, toColor);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

export function drawShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  blur: number = 10,
  color: string = "rgba(0,0,0,0.3)"
): void {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.fillStyle = "rgba(0,0,0,0)";
  ctx.fillRect(x, y, width, height);
  ctx.restore();
}

export function drawDecorativeElements(
  ctx: CanvasRenderingContext2D,
  width: number
): void {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.stroke();
  ctx.restore();
}

/**
 * Creates a card canvas with the correct backing-store size and CSS size.
 * The returned context is already scaled by the pixel ratio so all drawing
 * coordinates can use CSS pixels.
 */
export function createCardCanvas(
  width: number,
  height: number,
  pixelRatio: number = typeof devicePixelRatio !== "undefined"
    ? devicePixelRatio
    : 1
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context tidak tersedia");

  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.scale(pixelRatio, pixelRatio);

  return canvas;
}

export function validateCanvasDimensions(
  width: number,
  height: number
): { valid: boolean; reason?: string } {
  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return { valid: false, reason: "Dimensi kartu harus berupa angka" };
  }
  if (width <= 0 || height <= 0) {
    return { valid: false, reason: "Dimensi kartu harus lebih besar dari 0" };
  }
  if (width <= 10 || height <= 10) {
    return { valid: false, reason: "Dimensi kartu terlalu kecil" };
  }
  if (width > 10000 || height > 10000) {
    return { valid: false, reason: "Dimensi kartu terlalu besar" };
  }
  return { valid: true };
}