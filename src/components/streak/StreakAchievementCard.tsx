"use client";

import Image from "next/image";
import { useMemo } from "react";
import type { MemberStreak, UserAccount } from "@/lib/types";
import { STREAK_CARD_SIZES, streakAchievementScene, type StreakCardSize } from "@/lib/card/streak-card";
import { sceneToSvg } from "@/lib/card/scene";

export function StreakAchievementCard({
  member,
  streak,
  size,
}: {
  member: UserAccount;
  streak: MemberStreak;
  size: StreakCardSize;
}) {
  const scene = useMemo(() => streakAchievementScene(member, streak, size), [member, streak, size]);
  const svg = useMemo(() => sceneToSvg(scene), [scene]);
  const dimensions = STREAK_CARD_SIZES[size];
  return (
    <Image
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      alt={`Kartu pencapaian streak ${streak.currentStreak} pertemuan milik ${member.name}`}
      className="h-full w-full"
      width={dimensions.width}
      height={dimensions.height}
    />
  );
}
