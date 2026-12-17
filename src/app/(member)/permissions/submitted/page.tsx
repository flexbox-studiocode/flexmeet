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
import {
  formatScheduleInline,
  formatShortDate,
  formatSubmittedAt,
} from "@/lib/format";

function PermissionSubmittedContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const { state } = useFlexMeet();

  const request = id
    ? state.leaveRequests.find((lr) => lr.id === id)
    : state.leaveRequests[0];
  const meeting = request
    ? state.meetings.find((m) => m.id === request.meetingId)
    : undefined;

  const isPeriod = request?.requestType === "period";
  const periodLabel =
    request?.startDate && request?.endDate
      ? request.startDate === request.endDate
        ? request.startDate
        : `${request.startDate} – ${request.endDate}`
      : "Rentang tanggal";
  const subjectTitle = isPeriod
    ? `Izin periode · ${periodLabel}`
    : meeting?.title || "Pertemuan FlexBox";
  const subjectMeta = isPeriod
    ? `Diajukan ${formatShortDate(request!.createdAt)}`
    : meeting
      ? formatScheduleInline(meeting.startsAt)
      : "—";

  if (!request) {
    return (
      <div>
        <MemberHeader title="Detail pengajuan" backHref="/permissions" />
        <main className="px-5 pt-6">
          <Card className="space-y-4 p-6 text-center text-[14px] text-fb-ink-secondary">
            <p>Pengajuan izin tidak ditemukan.</p>
            <div>
              <Link
                href="/permissions"
                className="inline-flex h-[40px] items-center justify-center rounded-[8px] border border-fb-border px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-fb-bg"
              >
                Kembali ke riwayat izin
              </Link>
            </div>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div>
      <MemberHeader title="Pengajuan terkirim" backHref="/permissions" />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
          Pengajuan terkirim
        </h2>
        <p className="mt-1.5 text-[14px] text-fb-ink-secondary">
          Admin akan meninjau pengajuan kamu.
        </p>

        <Card className="mt-5 flex items-center justify-between gap-3 px-3.5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-fb-slate-soft text-fb-ink-secondary">
              <Calendar className="h-[16px] w-[16px]" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-fb-ink">
                {subjectTitle}
              </p>
              <p className="mt-0.5 text-[12px] text-fb-ink-secondary">
                {subjectMeta}
              </p>
            </div>
          </div>
          <StatusBadge tone="mid">Menunggu</StatusBadge>
        </Card>

        <Card className="mt-4 p-5">
          <div>
            <p className="text-[13px] font-bold text-fb-ink">Alasan</p>
            <p className="mt-1.5 text-[14px] text-fb-ink-secondary">{request.reason}</p>
          </div>

          <hr className="my-4 border-fb-border" />

          <div>
            <p className="text-[13px] font-bold text-fb-ink">Dikirim pada</p>
            <p className="mt-1.5 text-[13.5px] text-fb-ink-secondary">
              {formatSubmittedAt(request.createdAt)}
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
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
        </div>
      }
    >
      <PermissionSubmittedContent />
    </Suspense>
  );
}
