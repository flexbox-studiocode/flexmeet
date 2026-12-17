"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, Image as ImageIcon, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField, TextArea } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge, leaveBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import { usePrivateImage } from "@/lib/api/private-image";
import {
  formatLongDate,
  formatShortDateYear,
  formatTimeWib,
  leaveStatusLabel,
} from "@/lib/format";

export default function AdminReviewPermissionPage() {
  const params = useParams<{ id: string }>();
  const { state, reviewLeaveRequest, showToast } = useFlexMeet();

  const request = state.leaveRequests.find((lr) => lr.id === params.id);

  const user = request
    ? state.users.find((u) => u.id === request.userId)
    : undefined;
  const meeting = request
    ? state.meetings.find((m) => m.id === request.meetingId)
    : undefined;

  const [reviewNote, setReviewNote] = useState(request?.reviewNote || "");
  const [submitting, setSubmitting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<"approved" | "rejected" | null>(null);
  const { src: evidenceSrc, loading: evidenceLoading } = usePrivateImage(
    request?.evidencePreviewUrl
  );

  if (!request || !user) {
    return (
      <Card className="space-y-4 p-6 text-center text-[14px] text-fb-ink-secondary">
        <p>Pengajuan izin tidak ditemukan.</p>
        <div>
          <Link
            href="/admin/permissions"
            className="inline-flex h-[40px] items-center justify-center rounded-[8px] border border-fb-border px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-fb-bg"
          >
            Kembali ke pengajuan
          </Link>
        </div>
      </Card>
    );
  }

  const isPeriod = request.requestType === "period";
  const periodLabel =
    request.startDate && request.endDate
      ? request.startDate === request.endDate
        ? request.startDate
        : `${request.startDate} – ${request.endDate}`
      : "Rentang tanggal";
  const subjectLabel = isPeriod
    ? `Izin periode · ${periodLabel}`
    : meeting?.title ?? "Pertemuan FlexBox";
  const isPending = request.status === "pending";
  // In HTTP mode the snapshot points at the authorized evidence endpoint
  // (`/api/evidence/<id>`); in mock mode it can be an inline data URL. Either
  // way, if we have a name and a URL we must show the real photo.
  const hasEvidenceImage = Boolean(request.evidenceName && evidenceSrc);

  const handleDecision = async (decision: "approved" | "rejected") => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await reviewLeaveRequest({
        requestId: request.id,
        decision,
        reviewNote: reviewNote.trim() || undefined,
      });
      showToast(
        decision === "approved"
          ? "Pengajuan izin disetujui"
          : "Pengajuan izin ditolak",
        `${user.name} · ${subjectLabel}`
      );
    } catch (err) {
      showToast("Gagal memproses keputusan", apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            Tinjau pengajuan izin
          </h1>
          <p className="mt-1 text-[14px] text-fb-ink-secondary">
            {user.name} ·{" "}
            {isPeriod
              ? periodLabel
              : `${meeting?.title ?? "Pertemuan FlexBox"} · ${meeting ? formatLongDate(meeting.startsAt) : "-"}`}
          </p>
        </div>
        <Link
          href="/admin/permissions"
          className="inline-flex h-[40px] items-center gap-2 self-start rounded-[8px] border border-fb-border bg-white px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-fb-slate-muted sm:self-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali</span>
        </Link>
      </div>

      {/* Two-Column Review Layout — Figma 1:2944, 1:3012, 1:3077, 1:3138 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px] lg:items-start">
        {/* Left Card: Reason & Private Photo Evidence */}
        <Card className="p-6">
          <StatusBadge
            tone={leaveBadgeTone(request.status)}
            minWidth={false}
            className="px-4"
          >
            {leaveStatusLabel(request.status, true)}
          </StatusBadge>

          <h2 className="mt-5 text-[18px] font-bold text-fb-ink">
            Alasan pengajuan
          </h2>
          <p className="mt-3 text-[12px] font-bold uppercase tracking-[0.04em] text-fb-ink-secondary">
            {isPeriod ? "Izin periode" : "Izin pertemuan"}
          </p>
          <p className="mt-1 text-[15px] font-bold text-fb-ink">
            {request.reason}
          </p>
          {request.description && (
            <p className="mt-1.5 text-[14px] leading-relaxed text-fb-ink-secondary">
              {request.description}
            </p>
          )}

          <hr className="my-6 border-fb-border" />

          <h3 className="text-[15px] font-bold text-fb-ink">Bukti foto</h3>

          {request.evidenceName ? (
            <>
              <div className="mt-3.5 overflow-hidden rounded-[10px] border border-fb-border bg-fb-slate-soft">
                {hasEvidenceImage && evidenceSrc ? (
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="block w-full cursor-zoom-in"
                    aria-label="Perbesar bukti foto"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={evidenceSrc}
                      alt={`Bukti izin ${user.name}`}
                      className="max-h-[260px] w-full object-contain bg-fb-slate-soft"
                    />
                  </button>
                ) : evidenceLoading ? (
                  <div className="flex h-[176px] items-center justify-center text-[13px] text-fb-ink-secondary">
                    Memuat bukti foto…
                  </div>
                ) : (
                  <div className="flex h-[176px] flex-col items-center justify-center gap-3 px-4 text-center">
                    <ImageIcon
                      className="h-[30px] w-[30px] text-fb-blue"
                      strokeWidth={1.8}
                    />
                    <p className="text-[13px] text-fb-ink-secondary">
                      {request.evidenceName} · lampiran contoh
                    </p>
                  </div>
                )}
              </div>
              <p className="mt-3 text-[12px] text-fb-ink-secondary">
                Akses terbatas untuk pemilik pengajuan dan admin.
              </p>
            </>
          ) : (
            <p className="mt-2.5 text-[13.5px] text-fb-ink-secondary">
              Tidak ada foto yang dilampirkan.
            </p>
          )}
        </Card>

        {/* Right Card: Decision Controls or Recorded Decision */}
        <Card className="p-6">
          {isPending ? (
            <>
              <h2 className="text-[18px] font-bold text-fb-ink">
                Beri keputusan
              </h2>

              <div className="mt-4">
                <FormField
                  label="Catatan admin (opsional)"
                  htmlFor="admin-review-note"
                >
                  <TextArea
                    id="admin-review-note"
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Catatan untuk anggota"
                    className="min-h-[86px]"
                  />
                </FormField>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <Button
                  variant="soft"
                  fullWidth
                  size="sm"
                  disabled={submitting}
                  onClick={() => setPendingDecision("rejected")}
                  leftIcon={<X className="h-[15px] w-[15px]" strokeWidth={2} />}
                >
                  Tolak
                </Button>
                <Button
                  fullWidth
                  size="sm"
                  disabled={submitting}
                  onClick={() => setPendingDecision("approved")}
                  leftIcon={
                    <Check className="h-[15px] w-[15px]" strokeWidth={2.2} />
                  }
                >
                  Setujui
                </Button>
              </div>

              <p className="mt-5 text-[12.5px] leading-relaxed text-fb-ink-secondary">
                Izin yang disetujui dicatat sebagai izin dan memutus streak
                kehadiran.
              </p>
            </>
          ) : (
            <>
              <h2 className="text-[18px] font-bold text-fb-ink">
                Keputusan tercatat
              </h2>
              <p className="mt-3 text-[13px] text-fb-ink-secondary">
                {request.reviewedByName || "Admin FlexBox"} ·{" "}
                {request.reviewedAt
                  ? `${formatShortDateYear(request.reviewedAt)}, ${formatTimeWib(request.reviewedAt)}`
                  : "-"}
              </p>

              <p className="mt-3 text-[14px] font-bold text-fb-ink">
                {request.status === "approved"
                  ? "Pengajuan disetujui."
                  : request.status === "rejected"
                    ? "Pengajuan ditolak."
                    : "Pengajuan dibatalkan."}
              </p>

              {request.reviewNote && (
                <p className="mt-2 text-[13px] text-fb-ink-secondary">
                  Catatan: {request.reviewNote}
                </p>
              )}

              <div className="mt-6">
                <Link
                  href="/admin/permissions"
                  className="inline-flex h-[40px] w-full items-center justify-center rounded-[8px] border border-fb-border bg-white px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-fb-slate-muted"
                >
                  Kembali ke pengajuan
                </Link>
              </div>
            </>
          )}
        </Card>
      </div>

      {pendingDecision && (
        <ConfirmDialog
          open
          action={pendingDecision === "approved" ? "approve" : "reject"}
          title={pendingDecision === "approved" ? "Setujui pengajuan izin?" : "Tolak pengajuan izin?"}
          description={pendingDecision === "approved" ? "Kehadiran anggota akan dicatat sebagai izin." : "Pengajuan izin ini akan ditolak."}
          detail={<><strong>{user.name}</strong><br />{subjectLabel} · {request.reason}</>}
          consequence={pendingDecision === "approved" ? "Izin yang disetujui dicatat sebagai izin dan memutus streak kehadiran." : "Anggota tetap tercatat tidak hadir kecuali ada keputusan lain."}
          loading={submitting}
          onClose={() => !submitting && setPendingDecision(null)}
          onConfirm={async () => {
            if (submitting) return;
            await handleDecision(pendingDecision);
            setPendingDecision(null);
          }}
        />
      )}
      {/* Full-size photo preview */}
      {hasEvidenceImage && (
        <Modal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title="Bukti foto"
          description={`${user.name} · ${subjectLabel}`}
        >
          <div className="overflow-hidden rounded-[10px] border border-fb-border bg-slate-950">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={evidenceSrc!}
              alt={`Bukti izin ${user.name}`}
              className="max-h-[70vh] w-full object-contain"
            />
          </div>
          <div className="mt-4 flex justify-end">
            <Button size="sm" onClick={() => setPreviewOpen(false)}>
              Tutup
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
