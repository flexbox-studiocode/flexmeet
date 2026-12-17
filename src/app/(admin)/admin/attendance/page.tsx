"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, KeyRound, Presentation, RefreshCw, ScanLine } from "lucide-react";
import { SessionRoster } from "@/components/attendance/SessionRoster";
import { isQualifyingMeeting } from "@/lib/attendance-report";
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
import { downloadQrJpg, downloadQrPdf, downloadQrPng } from "@/lib/qr/export";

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
  const [downloading, setDownloading] = useState<"png" | "jpg" | "pdf" | null>(null);

  const sortedMeetings = useMemo(() => {
    const priority = { ongoing: 0, scheduled: 1, completed: 2, cancelled: 3 };
    return [...state.meetings].sort(
      (a, b) =>
        priority[a.status] - priority[b.status] ||
        (priority[a.status] < 2 ? 1 : -1) * (Date.parse(a.startsAt) - Date.parse(b.startsAt)),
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
    return state.attendanceSessions.find((s) => s.meetingId === meeting.id) || null;
  }, [meeting, state.attendanceSessions]);

  const { open: isOpen, closed: isClosed, early, qrValue } = useSessionWindow(meeting, session);
  const stats = useMemo(() => {
    if (!meeting) return null;
    const participants = new Set(meeting.participantIds);
    const recs = state.attendanceRecords.filter(
      (r) => r.meetingId === meeting.id && participants.has(r.userId),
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
        ? early
          ? "Menunggu waktu check-in"
          : "Absensi dibuka"
        : "Belum dibuka";
  const pct = stats.total > 0 ? Math.min(100, Math.round((stats.checkedIn / stats.total) * 100)) : 0;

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

  const safeFileBase = `flexmeet-qr-${
    meeting.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "pertemuan"
  }-${meeting.startsAt.slice(0, 10)}`;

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
            meeting.endsAt,
          )}`,
          validity: `QR berlaku sampai ${formatTimeWib(
            session?.qrExpiresAt || meeting.checkinClosesAt,
          )}`,
        });
      }
      showToast("QR diunduh", `Format ${format.toUpperCase()} disimpan.`);
    } catch (err) {
      showToast("Gagal mengunduh QR", err instanceof Error ? err.message : "Coba lagi.");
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
      showToast("Absensi ditutup", "Status seluruh peserta telah ditetapkan.");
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

  const recapAvailable = isQualifyingMeeting(
    meeting,
    state.serverNow ? new Date(state.serverNow) : new Date(),
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[32px] font-bold">Kontrol absensi</h1>
        {sortedMeetings.length > 1 && (
          <label className="w-full min-w-0 lg:max-w-[320px]">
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
      <section className="flex flex-wrap items-center justify-between gap-3 border-b border-fb-border pb-5">
        <div className="min-w-0 flex-[1_1_22rem]">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={isOpen ? (early ? "mid" : "success") : "neutral"}>
              {sessionLabel}
            </StatusBadge>
            <p className="text-sm text-fb-ink-secondary">
              {formatDayLongDateNoYear(meeting.startsAt)} ·{" "}
              {formatTimeRangeWib(meeting.startsAt, meeting.endsAt)}
            </p>
          </div>
          <h2 className="my-2 text-2xl font-bold leading-tight">{meeting.title}</h2>
          <p className="text-sm text-fb-ink-secondary">
            Check-in {formatTimeWib(session?.checkinOpensAt ?? meeting.checkinOpensAt, false)}–
            {formatTimeWib(session?.checkinClosesAt ?? meeting.checkinClosesAt)} · Terlambat mulai{" "}
            {formatTimeWib(session?.lateAfter ?? meeting.lateAfter)}
          </p>
        </div>
        {isOpen && (
          <a className="action-alt lg:hidden" href="#monitor">
            Pantau {stats.checkedIn}/{stats.total}
          </a>
        )}
        {isOpen ? (
          <button
            className="action-alt text-rose-800"
            disabled={busy}
            onClick={() => setConfirmAction("close")}
          >
            Tutup absensi
          </button>
        ) : recapAvailable ? (
          <Link className="action" href={`/admin/records?meetingId=${meeting.id}`}>
            Lihat rekap
          </Link>
        ) : (
          !isClosed &&
          !isCompleted &&
          !isCancelled && (
            <Link className="action" href={`/admin/attendance/open?meetingId=${meeting.id}`}>
              <ScanLine size={16} />
              Buka absensi
            </Link>
          )
        )}
      </section>
      <div
        className={isOpen ? "grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]" : ""}
      >
        {isOpen && (
          <Card className="min-w-0 space-y-4 p-4 sm:p-6">
            {qrValue ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">{isMockMode ? "QR demo" : "QR check-in"}</h2>
                  <p className="text-sm text-fb-ink-secondary">
                    Berlaku hingga {formatTimeWib(session?.qrExpiresAt || meeting.checkinClosesAt)}
                  </p>
                </div>
                <QrCodeBox value={qrValue} size={282} />
                <Link className="action w-full" href={`/admin/meetings/${meeting.id}/presentation`}>
                  <Presentation size={18} />
                  Tampilkan QR besar
                </Link>
                <div className="flex flex-wrap items-center justify-center gap-1 text-sm">
                  <span className="mr-2 inline-flex items-center gap-2 text-fb-ink-secondary">
                    <Download size={16} />
                    Unduh
                  </span>
                  {(["png", "jpg", "pdf"] as const).map((format) => (
                    <button
                      key={format}
                      disabled={!!downloading}
                      onClick={() => handleDownload(format)}
                      aria-label={`Unduh QR sebagai ${format.toUpperCase()}`}
                      className="min-h-11 rounded-lg px-2.5 font-semibold text-fb-blue hover:bg-fb-blue-soft disabled:opacity-60"
                    >
                      {downloading === format ? "…" : format.toUpperCase()}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p role="status" className="rounded-xl bg-amber-50 p-5 text-amber-900">
                QR kedaluwarsa atau tidak tersedia. Perbarui untuk melanjutkan.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-fb-border pt-4">
              <div>
                <h3 className="text-sm font-bold">Token cadangan</h3>
                {session?.backupTokenVisible && session.backupToken && (
                  <p data-testid="admin-backup-token" className="text-xl font-bold tracking-wider">
                    {formatTokenDisplay(session.backupToken, state.settings.backupTokenLength)}
                  </p>
                )}
              </div>
              {session?.backupTokenVisible && session.backupToken ? (
                <Button variant="secondary" size="sm" disabled={busy} onClick={handleToggleToken}>
                  Sembunyikan
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => setConfirmAction("token")}
                  leftIcon={<KeyRound size={15} />}
                >
                  Buat token
                </Button>
              )}
            </div>
            <button
              disabled={busy}
              onClick={() => setConfirmAction("qr")}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-fb-slate-soft text-sm font-semibold hover:bg-fb-border"
            >
              <RefreshCw size={16} />
              Perbarui QR
            </button>
          </Card>
        )}
        <Card className="min-w-0 space-y-5 p-4 sm:p-6">
          <div>
            <h2 id="monitor" tabIndex={-1} className="font-bold">
              {isClosed ? "Hasil akhir" : isOpen ? "Check-in masuk" : "Peserta pertemuan"}
            </h2>
            <div aria-live="polite" className="mt-2 flex items-baseline justify-between">
              <p className="text-3xl font-bold">
                {stats.checkedIn} / {stats.total}
              </p>
              <span className="font-bold text-fb-blue">{pct}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Persentase peserta check-in"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="my-3 h-2 overflow-hidden rounded-full bg-fb-slate-soft"
            >
              <div style={{ width: `${pct}%` }} className="h-full bg-fb-blue" />
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 pt-1 text-sm max-sm:grid-cols-1">
              {[
                ["Tepat waktu", stats.present],
                ["Terlambat", stats.late],
                ["Izin", stats.excused],
                [isClosed ? "Tanpa check-in atau izin" : "Belum check-in", stats.remaining],
              ].map(([label, n]) => (
                <div key={label} className="flex flex-wrap justify-between gap-1">
                  <dt className="text-fb-ink-secondary">{label}</dt>
                  <dd className="font-bold">{n}</dd>
                </div>
              ))}
            </dl>
          </div>
          <hr className="border-fb-border" />
          <SessionRoster key={meeting.id} meeting={meeting} closed={isClosed || isCancelled} />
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
          detail={
            <>
              <strong>{meeting.title}</strong>
              <br />
              {formatTimeRangeWib(meeting.startsAt, meeting.endsAt)}
            </>
          }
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
