"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Maximize,
  Minimize,
  RefreshCw,
  ShieldCheck,
  ScanLine,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { QrCodeBox } from "@/components/ui/QrCodeBox";
import { useSessionWindow } from "@/components/attendance/useSessionWindow";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import {
  formatDayLongDateNoYear,
  formatTimeRangeWib,
  formatTimeWib,
  formatTokenDisplay,
  meetingStatusLabel,
} from "@/lib/format";

export default function MeetingPresentationPage() {
  const params = useParams<{ id: string }>();
  const {
    state,
    hydrated,
    currentUser,
    regenerateSessionQr,
    generateBackupToken,
    showToast,
  } = useFlexMeet();

  const meetingId = String(params?.id ?? "");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<"qr" | "token" | null>(null);

  const meeting = useMemo(
    () => state.meetings.find((item) => item.id === meetingId) ?? null,
    [state.meetings, meetingId]
  );
  const session = useMemo(
    () => state.attendanceSessions.find((item) => item.meetingId === meetingId) ?? null,
    [state.attendanceSessions, meetingId]
  );
  const records = useMemo(() => {
    const roster = new Set(meeting?.participantIds);
    return state.attendanceRecords.filter((item) => item.meetingId === meetingId && roster.has(item.userId));
  }, [state.attendanceRecords, meetingId, meeting]);

  const isAdmin = currentUser?.role === "admin";
  const { open: isOpen, closed: isFinished, early, qrValue } = useSessionWindow(meeting, session);
  const isCancelled = meeting?.status === "cancelled";
  const statusLabel = early && session
    ? `Buka pukul ${formatTimeWib(session.checkinOpensAt)}`
    : isFinished && !isCancelled
      ? "Absensi ditutup"
      : meeting ? meetingStatusLabel(meeting.status, session?.status) : "";

  const present = records.filter((item) => item.status === "present").length;
  const late = records.filter((item) => item.status === "late").length;
  const checkedIn = present + late;
  const excused = records.filter((item) => item.status === "excused").length;
  const notCheckedIn = Math.max(0, (meeting?.participantIds.length ?? 0) - checkedIn - excused);

  useEffect(() => {
    const onFullscreenChange = () =>
      setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      showToast("Layar penuh tidak tersedia", "Periksa izin browser atau gunakan tampilan biasa.");
    }
  }, [showToast]);

  const runPendingAction = async () => {
    if (!pendingAction || busy) return;
    setBusy(true);
    try {
      if (pendingAction === "qr") {
        await regenerateSessionQr(meetingId);
        showToast("QR diperbarui", "Token cadangan ikut berganti.");
      } else {
        await generateBackupToken(meetingId);
        showToast("Token cadangan dibuat");
      }
      setPendingAction(null);
    } catch (err) {
      showToast("Gagal memproses", apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-white px-6 text-center">
        <h1 className="text-[22px] font-bold text-fb-ink">
          Pertemuan tidak ditemukan
        </h1>
        <Link
          href="/admin/meetings"
          className="text-[13px] font-bold text-fb-blue hover:underline"
        >
          Kembali ke daftar pertemuan
        </Link>
      </div>
    );
  }

  const canManage = isAdmin && isOpen && !isFinished && !isCancelled;
  // A scheduled/ongoing meeting without an open session must still offer the
  // path to open attendance — otherwise the admin sees "Buka kontrol absensi
  // untuk memulai." with no way to get there from the presentation screen.
  const canOpenSession = isAdmin && !isOpen && !isFinished && !isCancelled;

  return (
    <div className="min-h-screen w-full bg-fb-bg">
      <div className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col gap-5 p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <BrandLogo size="sm" />
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/attendance?meetingId=${meeting.id}`}
              className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-fb-border bg-white px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" /> Kembali
            </Link>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-fb-border bg-white px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-slate-50 cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize className="h-4 w-4" />
              ) : (
                <Maximize className="h-4 w-4" />
              )}
              {isFullscreen ? "Keluar fullscreen" : "Mulai fullscreen"}
            </button>
          </div>
        </header>

        <section className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
          {/* Primary QR presentation area */}
          <div className="flex min-w-0 flex-col items-center justify-center rounded-2xl border border-fb-border bg-white p-4 text-center sm:p-6">
            <h1 className="w-full break-words text-[26px] font-bold leading-tight text-fb-ink sm:text-[34px]">
              {meeting.title}
            </h1>
            <p className="mt-2 text-[15px] text-fb-ink-secondary">
              {formatDayLongDateNoYear(meeting.startsAt)} ·{" "}
              {formatTimeRangeWib(meeting.startsAt, meeting.endsAt)}
            </p>
            <div className="mt-4">
              <StatusBadge
                tone={isOpen ? "blue" : "neutral"}
              >
                {statusLabel}
              </StatusBadge>
            </div>

            <div className="mt-4 flex w-full max-w-[max(250px,46svh)] items-center justify-center">
              {canManage && qrValue ? (
                <QrCodeBox value={qrValue} size={480} />
              ) : (
                <div className="flex max-w-[420px] flex-col items-center gap-3 text-center">
                  <ScanLine className="h-12 w-12 text-fb-ink-secondary/60" strokeWidth={1.6} />
                  <p className="text-[16px] font-bold text-fb-ink">
                    {isCancelled
                      ? "Pertemuan dibatalkan — QR tidak tersedia."
                      : isFinished
                        ? "Sesi absensi telah ditutup."
                        : isOpen
                          ? "QR tidak tersedia. Perbarui QR untuk melanjutkan."
                          : "QR belum tersedia. Buka absensi untuk memulai."}
                  </p>
                  {canOpenSession && (
                    <Link
                      href={`/admin/attendance/open?meetingId=${meeting.id}`}
                      className="inline-flex h-[42px] items-center gap-2 rounded-[8px] bg-fb-navy px-5 text-[13px] font-bold text-white transition-colors hover:bg-fb-navy-hover"
                    >
                      <ScanLine className="h-4 w-4" /> Buka absensi
                    </Link>
                  )}
                </div>
              )}
            </div>

            {qrValue && session?.qrExpiresAt && (
              <p className="mt-3 text-[13px] font-bold text-fb-ink-secondary">
                QR berlaku sampai {formatTimeWib(session.qrExpiresAt)}
              </p>
            )}

            {canManage && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingAction("qr")}
                  className="inline-flex h-[40px] items-center gap-2 rounded-[8px] bg-fb-navy px-4 text-[13px] font-bold text-white transition-colors hover:bg-fb-navy-hover disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" /> Perbarui QR
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingAction("token")}
                  className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-fb-border bg-white px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" /> Buat token
                </button>
              </div>
            )}
          </div>

          {/* Statistics panel */}
          <aside className="flex min-w-0 flex-col justify-center gap-4 rounded-2xl border border-fb-border bg-fb-slate-soft p-4 sm:p-6">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-fb-ink-secondary">
                Status check-in
              </p>
              <p className="mt-1 text-[22px] font-bold text-fb-ink">{statusLabel}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <StatCard label="Peserta" value={meeting.participantIds.length} />
              <StatCard label="Sudah check-in" value={checkedIn} />
              <StatCard label="Hadir" value={present} />
              <StatCard label="Terlambat" value={late} />
              <StatCard label="Izin" value={excused} />
              <StatCard label={isFinished ? "Tanpa check-in atau izin" : "Belum check-in"} value={notCheckedIn} />
            </div>

            {session?.backupTokenVisible && session?.backupToken && canManage && (
              <div className="rounded-[10px] border border-fb-border bg-white p-4">
                <p className="text-[12px] font-bold text-fb-ink-secondary">
                  Token cadangan
                </p>
                <p className="mt-1 break-all text-[24px] font-bold tracking-[0.1em] text-fb-ink tabular-nums">
                  {formatTokenDisplay(session.backupToken, state.settings.backupTokenLength)}
                </p>
              </div>
            )}

            {(isFinished || isCancelled) && (
              <p className="rounded-[10px] border border-fb-border bg-white p-4 text-[12.5px] text-fb-ink-secondary">
                QR dan token tidak dapat digunakan lagi.
                {!isCancelled && <Link href={`/admin/records?meetingId=${meeting.id}`} className="mt-2 block font-bold text-fb-blue underline">Lihat rekap</Link>}
              </p>
            )}

            {isOpen && (
              <p className="text-[12px] text-fb-ink-secondary">
                Statistik diperbarui otomatis selama sesi terbuka.
              </p>
            )}
          </aside>
        </section>
      </div>

      {canManage && pendingAction && (
        <ConfirmDialog
          open
          action={pendingAction === "qr" ? "regenerate-qr" : "regenerate-token"}
          title={pendingAction === "qr" ? "Perbarui QR check-in?" : "Buat token cadangan baru?"}
          description={pendingAction === "qr" ? "QR lama dan token cadangan akan langsung dinonaktifkan." : "Token cadangan lama akan diganti dan tidak bisa dipakai lagi."}
          detail={<><strong>{meeting.title}</strong><br />{formatTimeRangeWib(meeting.startsAt, meeting.endsAt)}</>}
          consequence="Bagikan kode baru hanya kepada peserta yang berhak."
          loading={busy}
          onClose={() => !busy && setPendingAction(null)}
          onConfirm={runPendingAction}
        />
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[10px] border border-fb-border bg-white p-4">
      <p className="text-[11.5px] text-fb-ink-secondary">{label}</p>
      <p className="mt-1 text-[26px] font-bold leading-none text-fb-ink">
        {value}
      </p>
    </div>
  );
}
