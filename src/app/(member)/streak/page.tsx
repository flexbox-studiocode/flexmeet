"use client";

import React, { useState } from "react";
import { Check, TrendingUp, X } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Card } from "@/components/ui/Card";
import { InfoBanner } from "@/components/ui/InfoBanner";
import { StreakAchievementDialog } from "@/components/streak/StreakAchievementDialog";
import { useFlexMeet } from "@/context/FlexMeetContext";

export default function MemberStreakPage() {
  const { memberStreak, currentUser } = useFlexMeet();
  const member = currentUser?.role === "member" ? currentUser : null;
  const [openDialog, setOpenDialog] = useState(false);

  if (!member) return null;

  const currentStreak = memberStreak?.currentStreak ?? 0;
  const longestStreak = memberStreak?.longestStreak ?? 0;
  const recentMeetings = memberStreak?.recentMeetings ?? [];

  return (
    <div>
      <MemberHeader title="Streak" backHref="/dashboard" />
      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Streak kehadiran
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Lihat rangkaian pertemuan yang kamu hadiri.
        </p>

        {/* Current Streak Card */}
        <section
          aria-label="Streak saat ini"
          className="mt-5 rounded-[12px] bg-[#183a71] p-5 text-white"
        >
          <div className="flex items-center justify-between">
            <p className="text-[14px] font-bold text-white">Streak saat ini</p>
            <TrendingUp
              className="h-[18px] w-[18px] text-[#bedaff]"
              strokeWidth={2}
            />
          </div>

          <p className="mt-3 text-[54px] font-bold leading-none tracking-[-0.03em] text-[#bedaff]">
            {currentStreak}
          </p>
          <p className="mt-3 text-[13.5px] text-[#deebff]">
            pertemuan berturut-turut
          </p>
        </section>

        {/* Longest Streak Card */}
        <Card className="mt-3.5 flex items-center justify-between px-4 py-4">
          <span className="text-[14px] font-bold text-[#162644]">
            Streak terpanjang
          </span>
          <span className="text-[14px] font-bold text-[#2052a0]">
            {longestStreak} pertemuan
          </span>
        </Card>

        {/* Last Four Meetings */}
        <section aria-label="Empat pertemuan terakhir" className="mt-6">
          <h3 className="text-[18px] font-bold text-[#162644]">
            Empat pertemuan terakhir
          </h3>

          <div className="mt-3 grid grid-cols-4 gap-2.5">
            {recentMeetings.map((item) => (
              <div
                key={item.meetingId}
                title={`${item.title} (${item.dateLabel})`}
                className={`flex flex-col items-center justify-center rounded-[10px] py-4 text-center ${
                  item.attended ? "bg-[#deebff]" : "bg-[#eaf0f9]"
                }`}
              >
                {item.attended ? (
                  <Check
                    className="h-[16px] w-[16px] text-[#2052a0]"
                    strokeWidth={2.4}
                  />
                ) : (
                  <X
                    className="h-[16px] w-[16px] text-[#4a5d7a]"
                    strokeWidth={2.4}
                  />
                )}
                <span className="mt-2.5 text-[12px] font-bold text-[#162644]">
                  {item.dateLabel}
                </span>
              </div>
            ))}
          </div>
        </section>

        <InfoBanner
          tone="blue"
          className="mt-5"
          title="Bagaimana cara menghitungnya?"
          description="Hadir dan terlambat menambah streak. Izin atau absen memutus streak."
        />

        <p className="mt-4 text-[12px] text-[#4a5d7a]">
          Pertemuan opsional dan dibatalkan dilewati.
        </p>

        {/* Streak achievement card (download/share) */}
        {memberStreak && (
          <>
            <button
              type="button"
              onClick={() => setOpenDialog(true)}
              className="mt-6 w-full cursor-pointer rounded-md bg-[#183a71] px-6 py-3 text-[14px] font-bold text-white transition-colors hover:bg-[#122d59]"
            >
              Bagikan kartu pencapaian streak
            </button>

            <StreakAchievementDialog
              member={member}
              streak={memberStreak}
              open={openDialog}
              onClose={() => setOpenDialog(false)}
            />
          </>
        )}
      </main>
    </div>
  );
}
