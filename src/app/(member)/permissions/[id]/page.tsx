"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Calendar } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InfoBanner } from "@/components/ui/InfoBanner";
import { StatusBadge, leaveBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import {
  formatScheduleInline,
  formatShortDate,
  formatTimeWib,
  leaveStatusLabel,
} from "@/lib/format";

export default function MemberPermissionDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { state, withdrawLeaveRequest, showToast } = useFlexMeet();
  const [withdrawing, setWithdrawing] = useState(false);

  const request = state.leaveRequests.find((lr) => lr.id === params.id);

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
        <MemberHeader title="Detail izin" backHref="/permissions" />
        <main className="px-5 pt-6">
          <Card className="space-y-4 p-6 text-center text-[14px] text-[#4a5d7a]">
            <p>Pengajuan izin tidak ditemukan.</p>
            <div>
              <Link
                href="/permissions"
                className="inline-flex h-[40px] items-center justify-center rounded-[8px] border border-[#d8e2f2] px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f3f6fc]"
              >
                Kembali ke riwayat izin
              </Link>
            </div>
          </Card>
        </main>
      </div>
    );
  }

  const headingByStatus = {
    approved: "Izin disetujui",
    rejected: "Izin ditolak",
    pending: "Menunggu tinjauan",
    withdrawn: "Pengajuan dibatalkan",
  }[request.status];

  const adminNoteDisplay =
    request.reviewNote ||
    (request.reviewedByName && request.reviewedAt
      ? `${request.status === "approved" ? "Disetujui" : "Ditolak"} oleh ${request.reviewedByName} · ${formatShortDate(request.reviewedAt)}, ${formatTimeWib(request.reviewedAt)}`
      : "Belum ada catatan dari admin.");

  const handleWithdraw = async () => {
    if (withdrawing) return;
    setWithdrawing(true);
    try {
      await withdrawLeaveRequest(request.id);
      showToast("Pengajuan izin dibatalkan");
      router.push("/permissions");
    } catch (err) {
      showToast("Gagal membatalkan pengajuan", apiErrorMessage(err));
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div>
      <MemberHeader title="Detail izin" backHref="/permissions" />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          {headingByStatus}
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Keputusan untuk {subjectTitle}.
        </p>

        <Card className="mt-5 flex items-center justify-between gap-3 px-3.5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
              <Calendar className="h-[16px] w-[16px]" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-[#162644]">
                {subjectTitle}
              </p>
              <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                {subjectMeta}
              </p>
            </div>
          </div>
          <StatusBadge tone={leaveBadgeTone(request.status)}>
            {leaveStatusLabel(request.status)}
          </StatusBadge>
        </Card>

        <Card className="mt-4 p-5">
          <div>
            <p className="text-[13px] font-bold text-[#162644]">Alasan</p>
            <p className="mt-1.5 text-[14px] text-[#4a5d7a]">{request.reason}</p>
            {request.description && (
              <p className="mt-1 text-[13px] text-[#4a5d7a]">
                {request.description}
              </p>
            )}
          </div>

          <hr className="my-4 border-[#d8e2f2]" />

          <div>
            <p className="text-[13px] font-bold text-[#162644]">Catatan admin</p>
            <p className="mt-1.5 text-[13.5px] text-[#4a5d7a]">
              {adminNoteDisplay}
            </p>
          </div>
        </Card>

        <InfoBanner
          tone="blue"
          className="mt-4"
          title="Dampak pada streak"
          description="Izin disetujui tercatat sebagai izin dan memutus streak kehadiran."
        />

        <div className="mt-6 space-y-3">
          <Link href="/permissions" className="block">
            <Button fullWidth>Kembali ke riwayat izin</Button>
          </Link>
          {request.status === "pending" && (
            <Button
              variant="secondary"
              fullWidth
              disabled={withdrawing}
              onClick={handleWithdraw}
            >
              {withdrawing ? "Membatalkan..." : "Batalkan pengajuan"}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
