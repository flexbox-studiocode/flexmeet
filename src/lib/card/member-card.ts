/**
 * Scene builder for the FlexBox Member Identity Card (ID-1 landscape).
 * Layout logic lives here so both the on-screen preview and the
 * export pipeline share a single source of truth.
 */

import type { UserAccount } from "@/lib/types";
import { accountStatusLabel } from "@/lib/format";
import { ID1_PX_300 } from "./export";
import { BRAND, type CardScene, type SceneElement } from "./scene";

export type CardSide = "front" | "back";

const WIDTH = ID1_PX_300.width; // 1011
const HEIGHT = ID1_PX_300.height; // 638

export function memberIdentityScene(member: UserAccount, side: CardSide): CardScene {
  const elements: SceneElement[] = [];

  // Background gradient (navy → blue FlexBox)
  elements.push({
    kind: "rect",
    x: 0,
    y: 0,
    w: WIDTH,
    h: HEIGHT,
    gradient: { from: BRAND.blueLight, to: BRAND.navyDeep, angle: side === "front" ? 35 : 215 },
  });

  // Decorative circles
  elements.push({
    kind: "circle",
    cx: WIDTH - 60,
    cy: -40,
    radius: 230,
    fill: "rgba(255,255,255,0.06)",
  });
  elements.push({
    kind: "circle",
    cx: 60,
    cy: HEIGHT + 40,
    radius: 180,
    fill: "rgba(255,255,255,0.05)",
  });

  if (side === "front") {
    // Logo (mark)
    elements.push({
      kind: "image",
      href: "/images/flexbox-logo-mark.png",
      x: 52,
      y: 44,
      w: 66,
      h: 70,
    });

    // Avatar
    const avatarSize = 210;
    const avatarX = 52;
    const avatarY = HEIGHT - avatarSize - 52;
    if (member.avatarUrl) {
      elements.push({
        kind: "image",
        href: member.avatarUrl,
        x: avatarX,
        y: avatarY,
        w: avatarSize,
        h: avatarSize,
        clipCircle: true,
      });
    } else {
      elements.push({
        kind: "circle",
        cx: avatarX + avatarSize / 2,
        cy: avatarY + avatarSize / 2,
        radius: avatarSize / 2,
        fill: BRAND.blue,
      });
    }
    // Fallback initials are drawn on top when no avatar (canvas text).
    if (!member.avatarUrl) {
      elements.push({
        kind: "text",
        x: avatarX + avatarSize / 2,
        y: avatarY + avatarSize / 2 + 26,
        text: member.initials,
        size: 78,
        fill: BRAND.white,
        weight: "bold",
        align: "center",
      });
    }

    // Name + member code
    const textX = avatarX + avatarSize + 44;
    elements.push({
      kind: "text",
      x: textX,
      y: HEIGHT - 210,
      text: member.name,
      size: 58,
      fill: BRAND.white,
      weight: "bold",
    });
    elements.push({
      kind: "text",
      x: textX,
      y: HEIGHT - 150,
      text: member.memberCode || "—",
      size: 40,
      fill: BRAND.sky,
      weight: "bold",
    });
    elements.push({
      kind: "text",
      x: textX,
      y: HEIGHT - 96,
      text: "FlexBox Member",
      size: 28,
      fill: BRAND.skySoft,
      weight: "600",
    });

    // Status pill
    elements.push({
      kind: "rect",
      x: WIDTH - 300,
      y: HEIGHT - 110,
      w: 248,
      h: 56,
      r: 28,
      fill: BRAND.sky,
    });
    elements.push({
      kind: "text",
      x: WIDTH - 176,
      y: HEIGHT - 73,
      text: accountStatusLabel(member.accountStatus),
      size: 28,
      fill: BRAND.navy,
      weight: "bold",
      align: "center",
    });
  } else {
    const issued = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    elements.push({
      kind: "text",
      x: 52,
      y: 90,
      text: "FLEXBOX MEMBER CARD",
      size: 26,
      fill: BRAND.sky,
      weight: "bold",
    });
    elements.push({
      kind: "text",
      x: 52,
      y: 170,
      text: member.name,
      size: 48,
      fill: BRAND.white,
      weight: "bold",
    });
    elements.push({
      kind: "text",
      x: 52,
      y: 250,
      text: "Email",
      size: 22,
      fill: BRAND.mutedLight,
    });
    elements.push({
      kind: "text",
      x: 52,
      y: 292,
      text: member.email,
      size: 32,
      fill: BRAND.white,
    });
    elements.push({
      kind: "text",
      x: 52,
      y: 380,
      text: "Status",
      size: 22,
      fill: BRAND.mutedLight,
    });
    elements.push({
      kind: "text",
      x: 52,
      y: 422,
      text: accountStatusLabel(member.accountStatus),
      size: 32,
      fill: BRAND.white,
      weight: "bold",
    });
    elements.push({
      kind: "text",
      x: 52,
      y: 510,
      text: "Diterbitkan",
      size: 22,
      fill: BRAND.mutedLight,
    });
    elements.push({
      kind: "text",
      x: 52,
      y: 552,
      text: issued,
      size: 32,
      fill: BRAND.white,
    });
    elements.push({
      kind: "text",
      x: WIDTH - 52,
      y: HEIGHT - 44,
      text: member.memberCode || "—",
      size: 28,
      fill: BRAND.sky,
      weight: "bold",
      align: "right",
    });
  }

  return { width: WIDTH, height: HEIGHT, elements };
}
