"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FileText,
  KeyRound,
  Presentation,
  RefreshCw,
  ScanLine,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { QrCodeBox } from "@/components/ui/QrCodeBox";
import { useSessionWindow } from "@/components/attendance/useSessionWindow";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import { isMockMode } from "@/lib/api/service";
import {
  formatDayLongDateNoYear,
  formatTimeRangeWib,
  formatTimeWib,
  formatTokenDisplay,
} from "@/lib/format";
import {
  downloadQrJpg,
  downloadQrPdf,
  downloadQrPng,
} from "@/lib/qr/export";

function AdminAttendanceControlContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const meetingIdParam = searchParams.get("meetingId");

  const {
    state,
    activeMeeting,
    closeAttendanceSession,
    regenerateSessionQr,
    generateBackupToken,
    toggleBackupTokenVisibility,
    showToast,
  } = useFlexMeet();

  const [confirmAction, setConfirmAction] = useState<"close" | "qr" | "token" | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<"png" | "jpg" | "pdf" | null>(
    null
  );

  const sortedMeetings = useMemo(() => {
    const priority = { ongoing: 0, scheduled: 1, completed: 2, cancelled: 3 };
    return [...state.meetings].sort(
      (a, b) =>
        priority[a.status] - priority[b.status] ||
        (priority[a.status] < 2 ? 1 : -1) *
          (Date.parse(a.startsAt) - Date.parse(b.startsAt))
    );
  }, [state.meetings]);

  // A live refresh must never retarget a pending confirmation to another session.
  const [initialId] = useState(activeMeeting?.id ?? state.meetings[0]?.id);
  const meeting = useMemo(() => {
    if (meetingIdParam) {
      return state.meetings.find((m) => m.id === meetingIdParam) || null;
    }
    return state.meetings.find((m) => m.id === initialId) || activeMeeting || state.meetings[0] || null;
  }, [meetingIdParam, state.meetings, initialId, activeMeeting]);

  const session = useMemo(() => {
    if (!meeting) return null;
    return (
      state.attendanceSessions.find((s) => s.meetingId === meeting.id) || null
    );
  }, [meeting, state.attendanceSessions]);

  const { open: isOpen, closed: isClosed, early, qrValue } = useSessionWindow(meeting, session);
  const stats = useMemo(() => {
    if (!meeting) return null;
    const participants = new Set(meeting.participantIds);
    const recs = state.attendanceRecords.filter(
      (r) => r.meetingId === meeting.id && participants.has(r.userId)
    );
    const present = recs.filter((r) => r.status === "present").length;
    const late = recs.filter((r) => r.status === "late").length;
    const excused = recs.filter((r) => r.status === "excused").length;
    const total = meeting.participantIds.length;
    const checkedIn = present + late;
    const remaining = Math.max(0, total - checkedIn - excused);
    return { total, present, late, excused, remaining, checkedIn };
  }, [meeting, state.attendanceRecords]);

  if (!meeting || !stats) {
    return (
      <Card className="space-y-4 p-6 text-center text-[14px] text-fb-ink-secondary">
        <p>{meetingIdParam ? "Pertemuan tidak ditemukan." : "Belum ada pertemuan yang dipilih."}</p>
        <div>
          <Link
            href="/admin/meetings"
            className="inline-flex h-[40px] items-center justify-center rounded-[8px] border border-fb-border px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-fb-bg"
          >
            Kembali ke jadwal
          </Link>
        </div>
      </Card>
    );
  }

  const isCancelled = meeting.status === "cancelled";
  const isCompleted = meeting.status === "completed";
  const sessionLabel = isCancelled
    ? "Pertemuan dibatalkan"
    : isCompleted || isClosed
      ? "Absensi ditutup"
      : isOpen
        ? early ? "Menunggu waktu check-in" : "Absensi dibuka"
        : "Belum dibuka";
  const pct =
    stats.total > 0 ? Math.min(100, Math.round((stats.checkedIn / stats.total) * 100)) : 0;

  const handleRegenerateQr = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await regenerateSessionQr(meeting.id);
      showToast("QR diperbarui", "Kode QR lama telah dinonaktifkan.");
    } catch (err) {
      showToast("Gagal memperbarui QR", apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateToken = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await generateBackupToken(meeting.id);
      showToast("Token cadangan siap ditampilkan");
    } catch (err) {
      showToast("Gagal membuat token", apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleToken = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await toggleBackupTokenVisibility(meeting.id);
    } catch (err) {
      showToast("Gagal mengubah tampilan token", apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const safeFileBase = `flexmeet-qr-${meeting.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "pertemuan"}-${meeting.startsAt.slice(0, 10)}`;

  const handleDownload = async (format: "png" | "jpg" | "pdf") => {
    if (!qrValue || downloading) return;
    setDownloading(format);
    try {
      if (format === "png") {
        await downloadQrPng(qrValue, `${safeFileBase}.png`);
      } else if (format === "jpg") {
        await downloadQrJpg(qrValue, `${safeFileBase}.jpg`);
      } else {
        await downloadQrPdf(qrValue, `${safeFileBase}.pdf`, {
          title: meeting.title,
          schedule: `${formatDayLongDateNoYear(meeting.startsAt)} · ${formatTimeRangeWib(
            meeting.startsAt,
            meeting.endsAt
          )}`,
          validity: `QR berlaku sampai ${formatTimeWib(
            session?.qrExpiresAt || meeting.checkinClosesAt
          )}`,
        });
      }
      showToast("QR diunduh", `Format ${format.toUpperCase()} disimpan.`);
    } catch (err) {
      showToast(
        "Gagal mengunduh QR",
        err instanceof Error ? err.message : "Coba lagi."
      );
    } finally {
      setDownloading(null);
    }
  };

  const handleConfirmClose = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await closeAttendanceSession(meeting.id);
      setConfirmAction(null);
      showToast(
        "Absensi ditutup",
        "Status seluruh peserta telah ditetapkan."
      );
    } catch (err) {
      showToast("Gagal menutup absensi", apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmQr = async () => {
    await handleRegenerateQr();
    setConfirmAction(null);
  };

  const handleConfirmToken = async () => {
    await handleGenerateToken();
    setConfirmAction(null);
  };

  return (
    <div className="space-y-6">
      {/* Header + Meeting Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            Kontrol absensi
          </h1>
          <p className="mt-1 text-[14px] text-fb-ink-secondary">
            {meeting.title} · {formatDayLongDateNoYear(meeting.startsAt)} ·{" "}
            {formatTimeRangeWib(meeting.startsAt, meeting.endsAt)}
          </p>
        </div>

        {sortedMeetings.length > 1 && (
          <label className="block w-full lg:w-[320px]">
            <span className="sr-only">Pilih pertemuan</span>
            <select
              aria-label="Ganti pertemuan"
              value={meeting.id}
              onChange={(event) => {
                setConfirmAction(null);
                router.push(`/admin/attendance?meetingId=${encodeURIComponent(event.target.value)}`);
              }}
              className="h-[42px] w-full rounded-[8px] border border-fb-border bg-white px-3 text-[13.5px] font-medium text-fb-ink transition-colors hover:border-fb-border-strong"
            >
              {sortedMeetings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {formatDayLongDateNoYear(item.startsAt)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* Status Bar + Primary Session Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge tone={isOpen ? "blue" : "neutral"}>
            {sessionLabel}
          </StatusBadge>
          <p className="text-[13px] text-fb-ink-secondary">
            Jendela check-in{" "}
            {formatTimeWib(meeting.checkinOpensAt, false)}–
            {formatTimeWib(meeting.checkinClosesAt)} · terlambat mulai{" "}
            {formatTimeWib(meeting.lateAfter)}
          </p>
        </div>

        {isOpen ? (
          <Button
            variant="soft"
            size="sm"
            onClick={() => setConfirmAction("close")}
            className="self-start sm:self-auto"
          >
            Tutup absensi
          </Button>
        ) : isClosed || isCompleted ? (
          <Link
            href={`/admin/records?meetingId=${meeting.id}`}
            className="inline-flex h-[40px] items-center justify-center rounded-[8px] bg-fb-navy px-4 text-[13px] font-bold text-white transition-colors hover:bg-fb-navy-hover self-start sm:self-auto"
          >
            Lihat rekap
          </Link>
        ) : isCancelled ? null : (
          <Link
            href={`/admin/attendance/open?meetingId=${meeting.id}`}
            className="inline-flex h-[40px] items-center justify-center gap-2 rounded-[8px] bg-fb-navy px-4 text-[13px] font-bold text-white transition-colors hover:bg-fb-navy-hover self-start sm:self-auto"
          >
            <ScanLine className="h-4 w-4" />
            <span>Buka absensi</span>
          </Link>
        )}
      </div>

      {/* Two-Column Operational Cards — Figma 1:1402 / 1:1992 / 1:1909 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {/* Left Card: QR check-in + Token cadangan */}
        <Card className="min-w-0 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[18px] font-bold text-fb-ink">
              QR check-in
            </h2>
            <StatusBadge tone={qrValue ? "blue" : "neutral"}>
              {qrValue
                ? `Hingga ${formatTimeWib(session?.qrExpiresAt || meeting.checkinClosesAt)}`
                : isOpen ? "QR tidak tersedia" : "Tidak aktif"}
            </StatusBadge>
          </div>

          {qrValue ? (
            <>
              <div className="mt-6 flex flex-col items-center">
                <QrCodeBox value={qrValue} size={224} />
                <p className="mt-3.5 text-[12.5px] text-fb-ink-secondary">
                  {isMockMode
                    ? "QR demo · tampilkan kepada peserta"
                    : "Tampilkan kode QR kepada peserta"}
                </p>
                <Link
                  href={`/admin/meetings/${meeting.id}/presentation`}
                  className="mt-4 flex h-[46px] w-full items-center justify-center gap-2 rounded-[8px] bg-fb-navy px-4 text-sm font-bold text-white transition-colors hover:bg-fb-navy-hover"
                >
                  <Presentation size={17} aria-hidden /> Tampilkan QR besar
                </Link>
              </div>

              <div className="mt-4">
                <p className="text-[12px] font-bold text-fb-ink-secondary">
                  Unduh QR (siap cetak)
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={downloading !== null}
                    onClick={() => handleDownload("png")}
                    aria-label="Unduh QR sebagai PNG"
                  >
                    {downloading === "png" ? "…" : "PNG"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={downloading !== null}
                    onClick={() => handleDownload("jpg")}
                    aria-label="Unduh QR sebagai JPG"
                  >
                    {downloading === "jpg" ? "…" : "JPG"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={downloading !== null}
                    onClick={() => handleDownload("pdf")}
                    aria-label="Unduh QR sebagai PDF"
                  >
                    {downloading === "pdf" ? "…" : "PDF"}
                  </Button>
                </div>
              </div>

            </>
          ) : (
            <div className="mt-6 flex flex-col items-center rounded-xl bg-fb-slate-soft px-4 py-8 text-center text-fb-ink-secondary">
              <ScanLine className="size-9" aria-hidden />
              <p className="mt-4 text-sm">
                {isCancelled
                  ? "Pertemuan dibatalkan. QR tidak tersedia."
                  : isClosed || isCompleted
                    ? "Check-in telah berakhir"
                    : isOpen
                      ? "QR kedaluwarsa atau tidak tersedia. Perbarui untuk melanjutkan."
                      : "Sesi belum dibuka untuk check-in"}
              </p>
            </div>
          )}
          {isOpen && (
              <div className="mt-5">
                <Button
                  variant="secondary"
                  fullWidth
                  size="sm"
                  disabled={busy}
                  onClick={() => setConfirmAction("qr")}
                  className="relative"
                >
                  <RefreshCw
                    className="absolute left-3.5 h-[14px] w-[14px]"
                    strokeWidth={2}
                  />
                  <span>Perbarui QR</span>
                </Button>
                <p className="mt-2 text-center text-[11.5px] text-fb-ink-secondary">
                  Perbarui QR juga mengganti token cadangan.
                </p>
              </div>
          )}

          <hr className="my-6 border-fb-border" />

          {/* Token cadangan section */}
          <div>
            <p className="text-[14px] font-bold text-fb-ink">
              Token cadangan
            </p>

            {!isOpen ? (
              <p className="mt-1.5 text-[12.5px] text-fb-ink-secondary">
                {isCancelled
                  ? "Pertemuan dibatalkan; token tidak tersedia."
                  : isClosed || isCompleted
                    ? "Token sudah dinonaktifkan."
                    : "Buka absensi untuk membuat token cadangan."}
              </p>
            ) : session?.backupTokenVisible && session.backupToken ? (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                <p
                  data-testid="admin-backup-token"
                  className="text-[24px] font-bold tracking-[0.06em] text-fb-ink"
                >
                  {formatTokenDisplay(session.backupToken, state.settings.backupTokenLength)}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={handleToggleToken}
                >
                  Sembunyikan
                </Button>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12.5px] text-fb-ink-secondary">
                  Kode ditampilkan saat dibuat.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => setConfirmAction("token")}
                  leftIcon={<KeyRound className="h-[14px] w-[14px]" />}
                >
                  Buat token
                </Button>
              </div>
            )}
          </div>
        </Card>

        {/* Right Card: Check-in masuk / Hasil akhir */}
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">
            {isClosed ? "Hasil akhir" : "Check-in masuk"}
          </h2>

          <p className="mt-3 text-[40px] font-bold leading-none tracking-[-0.02em] text-fb-ink">
            {stats.checkedIn} / {stats.total}
          </p>
          <p className="mt-2 text-[13px] text-fb-ink-secondary">
            peserta sudah check-in
          </p>

          {/* Progress bar */}
          <div
            role="progressbar"
            aria-label="Persentase peserta check-in"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-4 h-[8px] w-full overflow-hidden rounded-full bg-fb-slate-soft"
          >
            <div
              className="h-full rounded-full bg-fb-blue transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="mt-5 divide-y divide-fb-border border-t border-fb-border">
            <div className="flex items-center justify-between py-3.5">
              <span className="text-[14px] text-fb-ink">
                Hadir tepat waktu
              </span>
              <StatusBadge tone="blue" minWidth={false} className="min-w-[44px]">
                {stats.present}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="text-[14px] text-fb-ink">Terlambat</span>
              <StatusBadge tone="mid" minWidth={false} className="min-w-[44px]">
                {stats.late}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="text-[14px] text-fb-ink">Izin disetujui</span>
              <StatusBadge tone="neutral" minWidth={false} className="min-w-[44px]">
                {stats.excused}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="text-[14px] text-fb-ink">
                {isClosed ? "Tidak hadir / menunggu izin" : "Belum check-in"}
              </span>
              <StatusBadge tone="muted" minWidth={false} className="min-w-[44px]">
                {stats.remaining}
              </StatusBadge>
            </div>
          </div>

          <div className="mt-5">
            <Link
              href={`/admin/records?meetingId=${meeting.id}`}
              className="relative flex h-[44px] w-full items-center justify-center rounded-[8px] border border-fb-border bg-white px-4 text-[13.5px] font-bold text-fb-ink transition-colors hover:bg-slate-50"
            >
              <FileText
                className="absolute left-4 h-[15px] w-[15px]"
                strokeWidth={1.9}
              />
              <span>Lihat daftar kehadiran</span>
            </Link>
          </div>
        </Card>
      </div>

      {isOpen && confirmAction && (
        <ConfirmDialog
          open
          action={
            confirmAction === "close"
              ? "close-attendance"
              : confirmAction === "qr"
                ? "regenerate-qr"
                : "regenerate-token"
          }
          title={
            confirmAction === "close"
              ? "Tutup absensi sekarang?"
              : confirmAction === "qr"
                ? "Perbarui QR check-in?"
                : "Buat token cadangan baru?"
          }
          description={
            confirmAction === "close"
              ? "Check-in akan berhenti. Status peserta ditetapkan berdasarkan check-in dan keputusan izin."
              : confirmAction === "qr"
                ? "QR lama dan token cadangan akan langsung dinonaktifkan."
                : "Token cadangan lama akan diganti dan tidak bisa dipakai lagi."
          }
          detail={<><strong>{meeting.title}</strong><br />{formatTimeRangeWib(meeting.startsAt, meeting.endsAt)}</>}
          consequence={
            confirmAction === "close"
              ? "Tindakan ini mengakhiri sesi absensi dan tidak dapat dibatalkan."
              : "Bagikan kode baru hanya kepada peserta yang berhak."
          }
          loading={busy}
          onClose={() => !busy && setConfirmAction(null)}
          onConfirm={
            confirmAction === "close"
              ? handleConfirmClose
              : confirmAction === "qr"
                ? handleConfirmQr
                : handleConfirmToken
          }
        />
      )}
    </div>
  );
}

export default function AdminAttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
        </div>
      }
    >
      <AdminAttendanceControlContent />
    </Suspense>
  );
}
