import type { MemberStreak, UserAccount } from "@/lib/types";
import { BRAND, type CardScene, type SceneElement } from "./scene";

export type StreakCardSize = "portrait" | "landscape" | "square";

export const STREAK_CARD_SIZES: Record<StreakCardSize, { width: number; height: number }> = {
  portrait: { width: 1080, height: 1350 },
  landscape: { width: 1920, height: 1080 },
  square: { width: 1080, height: 1080 },
};

interface Layout {
  padding: number;
  nameY: number;
  streakY: number;
  labelY: number;
  statsY: number;
  logoY: number;
  numberSize: number;
  nameSize: number;
}

function layoutFor(size: StreakCardSize): Layout {
  if (size === "landscape") {
    return {
      padding: 110,
      nameY: 315,
      streakY: 610,
      labelY: 700,
      statsY: 855,
      logoY: 102,
      numberSize: 300,
      nameSize: 72,
    };
  }

  if (size === "square") {
    return {
      padding: 84,
      nameY: 270,
      streakY: 555,
      labelY: 640,
      statsY: 790,
      logoY: 76,
      numberSize: 270,
      nameSize: 58,
    };
  }

  return {
    padding: 96,
    nameY: 300,
    streakY: 690,
    labelY: 785,
    statsY: 1015,
    logoY: 90,
    numberSize: 330,
    nameSize: 62,
  };
}

/** Real-data achievement scene. No attendance token, QR data, or account secret. */
export function streakAchievementScene(
  member: UserAccount,
  streak: Pick<MemberStreak, "currentStreak" | "longestStreak">,
  size: StreakCardSize
): CardScene {
  const { width, height } = STREAK_CARD_SIZES[size];
  const layout = layoutFor(size);
  const current = String(streak.currentStreak);
  const longest = String(streak.longestStreak);
  const elements: SceneElement[] = [
    {
      kind: "rect",
      x: 0,
      y: 0,
      w: width,
      h: height,
      gradient: { from: BRAND.navyDeep, to: BRAND.blueLight, angle: 45 },
    },
    { kind: "circle", cx: width * 0.94, cy: height * 0.06, radius: width * 0.3, fill: "rgba(190,218,255,0.10)" },
    { kind: "circle", cx: width * 0.04, cy: height * 0.96, radius: width * 0.26, fill: "rgba(255,255,255,0.05)" },
    {
      kind: "image",
      href: "/images/flexbox-logo-mark.png",
      x: layout.padding,
      y: layout.logoY,
      w: 72,
      h: 76,
    },
    {
      kind: "image",
      href: "/images/flexbox-wordmark.png",
      x: layout.padding + 90,
      y: layout.logoY + 14,
      w: 192,
      h: 43,
    },
    {
      kind: "text",
      x: layout.padding,
      y: layout.nameY - 72,
      text: "PENCAPAIAN KEHADIRAN",
      size: 26,
      fill: BRAND.sky,
      weight: "bold",
    },
    {
      kind: "text",
      x: layout.padding,
      y: layout.nameY,
      text: member.name,
      size: layout.nameSize,
      fill: BRAND.white,
      weight: "bold",
    },
    {
      kind: "text",
      x: width / 2,
      y: layout.streakY,
      text: current,
      size: layout.numberSize,
      fill: BRAND.sky,
      weight: "bold",
      align: "center",
    },
    {
      kind: "text",
      x: width / 2,
      y: layout.labelY,
      text: "PERTEMUAN BERTURUT-TURUT",
      size: 29,
      fill: BRAND.white,
      weight: "bold",
      align: "center",
    },
    {
      kind: "rect",
      x: layout.padding,
      y: layout.statsY - 54,
      w: width - layout.padding * 2,
      h: 112,
      r: 28,
      fill: "rgba(255,255,255,0.10)",
      stroke: "rgba(190,218,255,0.35)",
      strokeWidth: 1,
    },
    {
      kind: "text",
      x: width / 2,
      y: layout.statsY - 5,
      text: "Streak terpanjang",
      size: 25,
      fill: BRAND.skySoft,
      align: "center",
    },
    {
      kind: "text",
      x: width / 2,
      y: layout.statsY + 32,
      text: longest,
      size: 34,
      fill: BRAND.white,
      weight: "bold",
      align: "center",
    },
  ];

  return { width, height, elements };
}
