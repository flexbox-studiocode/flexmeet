/**
 * Neutral drawing model shared by the FlexBox Member Identity Card and the
 * FlexMeet Streak Achievement Card. A scene is a flat list of drawing
 * primitives that can be rendered either to a canvas (`drawScene`) or to a
 * true vector SVG (`sceneToSvg`).
 */

import { buildSvgCard, type SvgElement } from "./export";

export interface Gradient {
  from: string;
  to: string;
  /** Angle in degrees; 0 = left→right, 90 = top→bottom. */
  angle?: number;
}

export type SceneElement =
  | {
      kind: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      r?: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
      gradient?: Gradient;
    }
  | {
      kind: "circle";
      cx: number;
      cy: number;
      radius: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
      gradient?: Gradient;
    }
  | {
      kind: "text";
      x: number;
      y: number;
      text: string;
      size: number;
      fill: string;
      weight?: string;
      family?: string;
      align?: "left" | "center" | "right";
      opacity?: number;
    }
  | {
      kind: "image";
      href: string;
      x: number;
      y: number;
      w: number;
      h: number;
      clipCircle?: boolean;
      opacity?: number;
    }
  | {
      kind: "path";
      d: string;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    };

export interface CardScene {
  width: number;
  height: number;
  elements: SceneElement[];
}

export const BRAND = {
  navy: "#162644",
  navyDeep: "#0d1b33",
  blue: "#2052a0",
  blueDark: "#183a71",
  blueLight: "#1e4a9e",
  sky: "#bedaff",
  skySoft: "#deebff",
  white: "#ffffff",
  muted: "#4a5d7a",
  mutedLight: "#9db4d6",
  flame: "#ff8a3d",
  flameDeep: "#ff5d3b",
  border: "#d8e2f2",
  surface: "#f3f6fc",
};

function gradientPoints(angle: number, w: number, h: number) {
  const rad = (angle * Math.PI) / 180;
  const x = Math.cos(rad);
  const y = Math.sin(rad);
  return {
    x1: x <= 0 ? 0 : w,
    y1: y <= 0 ? 0 : h,
    x2: x <= 0 ? w : 0,
    y2: y <= 0 ? h : 0,
  };
}

function applyGradient(
  ctx: CanvasRenderingContext2D,
  gradient: Gradient,
  x: number,
  y: number,
  w: number,
  h: number
): CanvasGradient {
  const { x1, y1, x2, y2 } = gradientPoints(gradient.angle ?? 45, w, h);
  const g = ctx.createLinearGradient(x + x1, y + y1, x + x2, y + y2);
  g.addColorStop(0, gradient.from);
  g.addColorStop(1, gradient.to);
  return g;
}

/**
 * Renders a scene onto a 2D canvas context (already scaled by DPR).
 */
export function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: CardScene,
  images: Map<string, CanvasImageSource> = new Map()
): void {
  ctx.textBaseline = "alphabetic";
  for (const el of scene.elements) {
    ctx.save();
    if (el.opacity !== undefined) ctx.globalAlpha = el.opacity;

    switch (el.kind) {
      case "rect": {
        const r = el.r ?? 0;
        ctx.beginPath();
        if (r > 0) ctx.roundRect(el.x, el.y, el.w, el.h, Math.min(r, el.w / 2, el.h / 2));
        else ctx.rect(el.x, el.y, el.w, el.h);
        ctx.closePath();
        if (el.gradient) {
          ctx.fillStyle = applyGradient(ctx, el.gradient, el.x, el.y, el.w, el.h);
          ctx.fill();
        } else if (el.fill) {
          ctx.fillStyle = el.fill;
          ctx.fill();
        }
        if (el.stroke && el.strokeWidth) {
          ctx.strokeStyle = el.stroke;
          ctx.lineWidth = el.strokeWidth;
          ctx.stroke();
        }
        break;
      }
      case "circle": {
        ctx.beginPath();
        ctx.arc(el.cx, el.cy, el.radius, 0, Math.PI * 2);
        ctx.closePath();
        if (el.gradient) {
          const g = ctx.createLinearGradient(
            el.cx - el.radius,
            el.cy - el.radius,
            el.cx + el.radius,
            el.cy + el.radius
          );
          g.addColorStop(0, el.gradient.from);
          g.addColorStop(1, el.gradient.to);
          ctx.fillStyle = g;
          ctx.fill();
        } else if (el.fill) {
          ctx.fillStyle = el.fill;
          ctx.fill();
        }
        if (el.stroke && el.strokeWidth) {
          ctx.strokeStyle = el.stroke;
          ctx.lineWidth = el.strokeWidth;
          ctx.stroke();
        }
        break;
      }
      case "text": {
        ctx.fillStyle = el.fill;
        ctx.font = `${el.weight ?? "normal"} ${el.size}px ${
          el.family ?? "sans-serif"
        }`;
        ctx.textAlign =
          el.align === "center" ? "center" : el.align === "right" ? "right" : "left";
        ctx.fillText(el.text, el.x, el.y);
        break;
      }
      case "image": {
        const img = images.get(el.href);
        if (!img) break;
        ctx.beginPath();
        if (el.clipCircle) {
          ctx.arc(el.x + el.w / 2, el.y + el.h / 2, el.w / 2, 0, Math.PI * 2);
        } else {
          ctx.rect(el.x, el.y, el.w, el.h);
        }
        ctx.clip();
        ctx.drawImage(img, el.x, el.y, el.w, el.h);
        break;
      }
      case "path": {
        if (typeof Path2D === "undefined") break;
        const p = new Path2D(el.d);
        if (el.fill) {
          ctx.fillStyle = el.fill;
          ctx.fill(p);
        }
        if (el.stroke && el.strokeWidth) {
          ctx.strokeStyle = el.stroke;
          ctx.lineWidth = el.strokeWidth;
          ctx.stroke(p);
        }
        break;
      }
    }
    ctx.restore();
  }
}

/**
 * Converts a scene to a true vector SVG string. Text is emitted as real
 * `<text>` elements, shapes as `<rect>`/`<circle>`/`<path>`, images as
 * embedded data URLs. No scripts and no external resources.
 */
export function sceneToSvg(scene: CardScene): string {
  const defs: string[] = [];
  const elements: SvgElement[] = [];
  let counter = 0;

  const anchor = (align?: "left" | "center" | "right"): "start" | "middle" | "end" =>
    align === "center" ? "middle" : align === "right" ? "end" : "start";

  for (const el of scene.elements) {
    switch (el.kind) {
      case "rect": {
        if (el.gradient) {
          const id = `grad${counter++}`;
          const { x1, y1, x2, y2 } = gradientPoints(el.gradient.angle ?? 45, el.w, el.h);
          defs.push(
            `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${
              el.x + x1
            }" y1="${el.y + y1}" x2="${el.x + x2}" y2="${el.y + y2}"><stop offset="0" stop-color="${
              el.gradient.from
            }"/><stop offset="1" stop-color="${el.gradient.to}"/></linearGradient>`
          );
          elements.push({
            type: "rect",
            x: el.x,
            y: el.y,
            width: el.w,
            height: el.h,
            radius: el.r,
            fill: `url(#${id})`,
            stroke: el.stroke,
            strokeWidth: el.strokeWidth,
            opacity: el.opacity,
          });
        } else {
          elements.push({
            type: "rect",
            x: el.x,
            y: el.y,
            width: el.w,
            height: el.h,
            radius: el.r,
            fill: el.fill,
            stroke: el.stroke,
            strokeWidth: el.strokeWidth,
            opacity: el.opacity,
          });
        }
        break;
      }
      case "circle": {
        let fill = el.fill;
        if (el.gradient) {
          const id = `grad${counter++}`;
          defs.push(
            `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${
              el.cx - el.radius
            }" y1="${el.cy - el.radius}" x2="${el.cx + el.radius}" y2="${
              el.cy + el.radius
            }"><stop offset="0" stop-color="${el.gradient.from}"/><stop offset="1" stop-color="${
              el.gradient.to
            }"/></linearGradient>`
          );
          fill = `url(#${id})`;
        }
        elements.push({
          type: "circle",
          x: el.cx,
          y: el.cy,
          width: el.radius,
          fill,
          stroke: el.stroke,
          strokeWidth: el.strokeWidth,
          opacity: el.opacity,
        });
        break;
      }
      case "text":
        elements.push({
          type: "text",
          x: el.x,
          y: el.y,
          text: el.text,
          fontSize: el.size,
          fill: el.fill,
          fontWeight: el.weight,
          fontFamily: el.family,
          textAnchor: anchor(el.align),
          opacity: el.opacity,
        });
        break;
      case "image": {
        if (el.clipCircle) {
          const id = `clip${counter++}`;
          defs.push(
            `<clipPath id="${id}"><circle cx="${el.x + el.w / 2}" cy="${
              el.y + el.h / 2
            }" r="${el.w / 2}"/></clipPath>`
          );
          elements.push({
            type: "image",
            href: el.href,
            x: el.x,
            y: el.y,
            width: el.w,
            height: el.h,
            opacity: el.opacity,
            clipId: id,
          });
        } else {
          elements.push({
            type: "image",
            href: el.href,
            x: el.x,
            y: el.y,
            width: el.w,
            height: el.h,
            opacity: el.opacity,
          });
        }
        break;
      }
      case "path":
        elements.push({
          type: "path",
          d: el.d,
          fill: el.fill,
          stroke: el.stroke,
          strokeWidth: el.strokeWidth,
          opacity: el.opacity,
        });
        break;
    }
  }

  const svg = buildSvgCard(scene.width, scene.height, elements);
  if (defs.length === 0) return svg;
  return svg.replace(">", `>\n<defs>${defs.join("")}</defs>`);
}
