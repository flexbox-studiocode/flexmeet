"use client";

import React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Calendar } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InfoBanner } from "@/components/ui/InfoBanner";
import { StatusBadge, leaveBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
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

  const request =
    state.leaveRequests.find((lr) => lr.id === params.id) ||
    state.leaveRequests.find((lr) => lr.id === "lr-nara-nov21") ||
    state.leaveRequests[0];

  const meeting = request
    ? state.meetings.find((m) => m.id === request.meetingId)
    : undefined;

  if (!request) {
    return (
      <div>
        <MemberHeader title="Detail izin" backHref="/permissions" />
        <main className="px-5 pt-6">
          <Card className="p-6 text-center text-[14px] text-[#4a5d7a]">
            Pengajuan izin tidak ditemukan.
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
    await withdrawLeaveRequest(request.id);
    showToast("Pengajuan izin dibatalkan");
    router.push("/permissions");
  };

  return (
    <div>
      <MemberHeader title="Detail izin" backHref="/permissions" />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          {headingByStatus}
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Keputusan untuk {meeting?.title || "Pertemuan FlexBox"}.
        </p>

        <Card className="mt-5 flex items-center justify-between gap-3 px-3.5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
              <Calendar className="h-[16px] w-[16px]" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-[#162644]">
                {meeting?.title || "Sync Tim Mingguan"}
              </p>
              <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                {meeting
                  ? formatScheduleInline(meeting.startsAt)
                  : "21 Nov · 09.00 WIB"}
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
            <Button variant="secondary" fullWidth onClick={handleWithdraw}>
              Batalkan pengajuan
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
