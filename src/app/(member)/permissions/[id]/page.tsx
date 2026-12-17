"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Calendar } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InfoBanner } from "@/components/ui/InfoBanner";
import { StatusBadge, leaveBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import { usePrivateImage } from "@/lib/api/private-image";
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
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  const request = state.leaveRequests.find((lr) => lr.id === params.id);
  const { src: evidenceSrc, loading: evidenceLoading } = usePrivateImage(
    request?.evidencePreviewUrl
  );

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
          <div className="mx-auto max-w-2xl">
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
          </div>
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
      setConfirmWithdraw(false);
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
        <div className="mx-auto max-w-2xl">
          <h1 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            {headingByStatus}
          </h1>
          <p className="mt-1.5 text-[14px] text-fb-ink-secondary">
            Keputusan untuk {subjectTitle}.
          </p>

          <Card className="mt-5 flex items-center justify-between gap-3 px-4 py-3.5">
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
            <StatusBadge tone={leaveBadgeTone(request.status)}>
              {leaveStatusLabel(request.status)}
            </StatusBadge>
          </Card>

          <Card className="mt-4 p-5">
            <div>
              <p className="text-[13px] font-bold text-fb-ink">Alasan</p>
              <p className="mt-1.5 text-[14px] text-fb-ink-secondary">{request.reason}</p>
              {request.description && (
                <p className="mt-1 text-[13px] text-fb-ink-secondary">
                  {request.description}
                </p>
              )}
            </div>

            {request.evidenceName && (
              <>
                <hr className="my-4 border-fb-border" />
                <div>
                  <p className="text-[13px] font-bold text-fb-ink">Bukti foto</p>
                  <div className="mt-2.5 overflow-hidden rounded-xl border border-fb-border bg-fb-slate-soft">
                    {evidenceSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={evidenceSrc}
                        alt={`Bukti izin ${request.evidenceName}`}
                        className="max-h-[240px] w-full object-contain"
                      />
                    ) : evidenceLoading ? (
                      <p className="px-4 py-8 text-center text-xs text-fb-ink-secondary">
                        Memuat bukti foto…
                      </p>
                    ) : (
                      <p className="px-4 py-6 text-center text-xs text-fb-ink-secondary">
                        {request.evidenceName}
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}

            <hr className="my-4 border-fb-border" />

            <div>
              <p className="text-[13px] font-bold text-fb-ink">Catatan admin</p>
              <p className="mt-1.5 text-[13.5px] text-fb-ink-secondary">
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
            <Link
              href="/permissions"
              className="inline-flex h-[46px] w-full items-center justify-center rounded-[8px] bg-fb-navy px-5 text-[14px] font-bold text-white transition-colors hover:bg-fb-navy-hover"
            >
              Kembali ke riwayat izin
            </Link>
            {request.status === "pending" && (
              <Button
                variant="secondary"
                fullWidth
                disabled={withdrawing}
                onClick={() => setConfirmWithdraw(true)}
              >
                {withdrawing ? "Membatalkan..." : "Batalkan pengajuan"}
              </Button>
            )}
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={confirmWithdraw}
        action="cancel"
        title="Batalkan pengajuan izin?"
        description="Pengajuan izin yang dibatalkan tidak akan ditinjau oleh admin."
        detail={
          <>
            <strong>{subjectTitle}</strong>
            <br />
            {request.reason}
          </>
        }
        confirmLabel="Ya, batalkan"
        loading={withdrawing}
        onClose={() => !withdrawing && setConfirmWithdraw(false)}
        onConfirm={handleWithdraw}
      />
    </div>
  );
}
