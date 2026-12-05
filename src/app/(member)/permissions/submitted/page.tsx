"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Calendar } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { formatScheduleInline, formatSubmittedAt } from "@/lib/format";

function PermissionSubmittedContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const { state } = useFlexMeet();

  const request =
    state.leaveRequests.find((lr) => lr.id === id) || state.leaveRequests[0];
  const meeting = request
    ? state.meetings.find((m) => m.id === request.meetingId)
    : state.meetings.find((m) => m.id === "mtg-dec12");

  return (
    <div>
      <MemberHeader title="Pengajuan terkirim" backHref="/permissions" />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Pengajuan terkirim
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Admin akan meninjau pengajuan kamu.
        </p>

        <Card className="mt-5 flex items-center justify-between gap-3 px-3.5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
              <Calendar className="h-[16px] w-[16px]" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-[#162644]">
                {meeting?.title || "Review Desain"}
              </p>
              <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                {meeting
                  ? formatScheduleInline(meeting.startsAt)
                  : "12 Des · 09.00 WIB"}
              </p>
            </div>
          </div>
          <StatusBadge tone="mid">Menunggu</StatusBadge>
        </Card>

        <Card className="mt-4 p-5">
          <div>
            <p className="text-[13px] font-bold text-[#162644]">Alasan</p>
            <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
              {request?.reason || "Agenda keluarga"}
            </p>
          </div>

          <hr className="my-4 border-[#d8e2f2]" />

          <div>
            <p className="text-[13px] font-bold text-[#162644]">Dikirim pada</p>
            <p className="mt-1.5 text-[13.5px] text-[#4a5d7a]">
              {request
                ? formatSubmittedAt(request.createdAt)
                : "5 Des 2026 · 09.18 WIB"}
            </p>
          </div>
        </Card>

        <div className="mt-12">
          <Link href="/permissions" className="block">
            <Button fullWidth>Kembali ke riwayat izin</Button>
          </Link>
        </div>
      </main>
    </div>
  );
}

export default function PermissionSubmittedPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d8e2f2] border-t-[#183a71]" />
        </div>
      }
    >
      <PermissionSubmittedContent />
    </Suspense>
  );
}
