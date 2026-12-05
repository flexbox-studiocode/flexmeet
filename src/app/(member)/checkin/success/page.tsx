"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InfoBanner } from "@/components/ui/InfoBanner";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  attendanceStatusLabel,
  checkinMethodLabel,
  formatTimeWib,
} from "@/lib/format";

function CheckinSuccessContent() {
  const searchParams = useSearchParams();
  const methodParam = searchParams.get("method");
  const { lastCheckinResult, memberStreak, activeMeeting } = useFlexMeet();

  const isToken =
    methodParam === "token" ||
    lastCheckinResult?.record.checkinMethod === "token";

  const meetingTitle =
    lastCheckinResult?.meeting.title ||
    activeMeeting?.title ||
    "Sync Tim Mingguan";
  const statusText = lastCheckinResult
    ? attendanceStatusLabel(lastCheckinResult.record.status, "member")
    : isToken
      ? "Terlambat"
      : "Hadir";
  const timeText = lastCheckinResult?.record.checkedInAt
    ? formatTimeWib(lastCheckinResult.record.checkedInAt)
    : isToken
      ? "09.13 WIB"
      : "09.08 WIB";
  const methodText = lastCheckinResult
    ? checkinMethodLabel(lastCheckinResult.record.checkinMethod)
    : isToken
      ? "Token"
      : "QR";
  const streakCount =
    lastCheckinResult?.newStreak ?? memberStreak?.currentStreak ?? 5;

  return (
    <div>
      <MemberHeader title="Check-in berhasil" backHref="/dashboard" />

      <main className="px-5 pt-6">
        <Card className="p-6 text-center">
          <div className="mx-auto flex h-[74px] w-[74px] items-center justify-center rounded-full bg-[#deebff] text-[#2052a0]">
            <Check className="h-[30px] w-[30px]" strokeWidth={2.5} />
          </div>

          <h2 className="mt-5 text-[26px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Check-in berhasil
          </h2>
          <p className="mt-1.5 text-[14px] text-[#4a5d7a]">{meetingTitle}</p>

          <hr className="my-5 border-[#d8e2f2]" />

          <dl className="space-y-3 text-[13.5px]">
            <div className="flex items-center justify-between">
              <dt className="text-[#4a5d7a]">Status</dt>
              <dd className="font-bold text-[#162644]">{statusText}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#4a5d7a]">Waktu</dt>
              <dd className="font-bold text-[#162644]">{timeText}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#4a5d7a]">Metode</dt>
              <dd className="font-bold text-[#162644]">{methodText}</dd>
            </div>
          </dl>
        </Card>

        <InfoBanner
          tone="blue"
          className="mt-4"
          title={`Streak bertambah menjadi ${streakCount}`}
          description="Check-in tercatat di rekap absensi."
        />

        <div className="mt-5 space-y-3">
          <Link href="/attendance" className="block">
            <Button fullWidth>Lihat rekap absensi</Button>
          </Link>
          <Link href="/dashboard" className="block">
            <Button variant="secondary" fullWidth>
              Kembali ke beranda
            </Button>
          </Link>
        </div>
      </main>
    </div>
  );
}

export default function CheckinSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d8e2f2] border-t-[#183a71]" />
        </div>
      }
    >
      <CheckinSuccessContent />
    </Suspense>
  );
}
