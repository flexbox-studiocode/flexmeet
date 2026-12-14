import { describe, expect, it } from "vitest";
import {
  STREAK_CARD_SIZES,
  streakAchievementScene,
} from "@/lib/card/streak-card";
import type { MemberStreak, UserAccount } from "@/lib/types";

const member: UserAccount = {
  id: "member-1",
  name: "Nara Putri",
  email: "nara@example.com",
  role: "member",
  memberCode: "FB-001",
  accountStatus: "active",
  initials: "NP",
  avatarUrl: null,
  createdAt: "2026-12-14T00:00:00.000Z",
  updatedAt: "2026-12-14T00:00:00.000Z",
};

const streak: MemberStreak = {
  userId: member.id,
  currentStreak: 6,
  longestStreak: 9,
  recentMeetings: [],
  calculatedAt: "2026-12-14T00:00:00.000Z",
};

function text(scene: ReturnType<typeof streakAchievementScene>) {
  return scene.elements
    .filter((element) => element.kind === "text")
    .map((element) => element.text);
}

describe("streakAchievementScene", () => {
  it.each(["portrait", "landscape", "square"] as const)(
    "memakai dimensi %s yang benar",
    (size) => {
      const scene = streakAchievementScene(member, streak, size);
      expect(scene.width).toBe(STREAK_CARD_SIZES[size].width);
      expect(scene.height).toBe(STREAK_CARD_SIZES[size].height);
    }
  );

  it("memakai streak dan identitas anggota aktual", () => {
    const scene = streakAchievementScene(member, streak, "portrait");
    expect(text(scene)).toEqual(expect.arrayContaining(["Nara Putri", "6", "9"]));
  });

  it("tetap menunjukkan streak nol tanpa fallback palsu", () => {
    const scene = streakAchievementScene(member, { ...streak, currentStreak: 0, longestStreak: 0 }, "square");
    expect(text(scene)).toEqual(expect.arrayContaining(["0"]));
    expect(text(scene)).not.toEqual(expect.arrayContaining(["4", "8"]));
  });

  it("memuat kedua logo resmi tanpa token atau kata sandi", () => {
    const scene = streakAchievementScene(member, streak, "landscape");
    const images = scene.elements.filter((element) => element.kind === "image");
    expect(images.map((element) => element.href)).toEqual(
      expect.arrayContaining([
        "/images/flexbox-logo-mark.png",
        "/images/flexbox-wordmark.png",
      ])
    );
    expect(text(scene).join(" ").toLowerCase()).not.toMatch(/token|password|secret/);
  });
});
