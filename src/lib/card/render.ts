/**
 * Browser-side helpers that turn a CardScene into a canvas or an SVG string.
 * Every image href is loaded with CORS handling (`crossOrigin="anonymous"`) so
 * the canvas never becomes tainted and `toBlob`/`toDataURL` always succeed.
 */

import { fetchPrivateImage, isProtectedImagePath } from "@/lib/api/private-image";
import { loadImage } from "./canvas";
import { drawScene, sceneToSvg, type CardScene } from "./scene";

/**
 * Loads every remote image referenced by the scene into a map keyed by href.
 * Protected API image paths (member avatars) are fetched with the tab's Bearer
 * credential before decoding into an HTMLImageElement.
 * Failed images are skipped so the scene still renders (the drawing helper
 * falls back to placeholders for missing images).
 */
export async function loadSceneImages(
  scene: CardScene
): Promise<Map<string, HTMLImageElement>> {
  const map = new Map<string, HTMLImageElement>();
  const urls = new Set<string>();
  for (const el of scene.elements) {
    if (el.kind === "image" && el.href) urls.add(el.href);
  }
  await Promise.all(
    Array.from(urls).map(async (href) => {
      try {
        if (isProtectedImagePath(href)) {
          const blob = await fetchPrivateImage(href);
          const objectUrl = URL.createObjectURL(blob);
          try {
            const img = await loadImage(objectUrl);
            map.set(href, img);
          } finally {
            URL.revokeObjectURL(objectUrl);
          }
          return;
        }
        const img = await loadImage(href, { crossOrigin: "anonymous" });
        map.set(href, img);
      } catch {
        // Skip failed images: the scene renders a placeholder instead.
      }
    })
  );
  return map;
}

/**
 * Draws a scene onto a provided 2D context, loading its images first.
 */
export async function drawSceneToContext(
  ctx: CanvasRenderingContext2D,
  scene: CardScene
): Promise<void> {
  const images = await loadSceneImages(scene);
  drawScene(ctx, scene, images);
}

/**
 * Renders a scene to a fresh canvas at the scene's native size.
 */
export async function renderSceneToCanvas(
  scene: CardScene,
  pixelRatio = 1
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(scene.width * pixelRatio);
  canvas.height = Math.round(scene.height * pixelRatio);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context tidak tersedia");
  ctx.scale(pixelRatio, pixelRatio);
  await drawSceneToContext(ctx, scene);
  return canvas;
}

/**
 * Converts a scene directly to a true vector SVG string.
 */
export function renderSceneToSvg(scene: CardScene): string {
  return sceneToSvg(scene);
}
