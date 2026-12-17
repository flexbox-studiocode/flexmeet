"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Maximize, Minimize, RefreshCw, ShieldCheck, ScanLine } from "lucide-react";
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
  const { state, hydrated, currentUser, regenerateSessionQr, generateBackupToken, showToast } =
    useFlexMeet();

  const meetingId = String(params?.id ?? "");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<"qr" | "token" | null>(null);

  const meeting = useMemo(
    () => state.meetings.find((item) => item.id === meetingId) ?? null,
    [state.meetings, meetingId],
  );
  const session = useMemo(
    () => state.attendanceSessions.find((item) => item.meetingId === meetingId) ?? null,
    [state.attendanceSessions, meetingId],
  );
  const records = useMemo(() => {
    const roster = new Set(meeting?.participantIds);
    return state.attendanceRecords.filter(
      (item) => item.meetingId === meetingId && roster.has(item.userId),
    );
  }, [state.attendanceRecords, meetingId, meeting]);

  const isAdmin = currentUser?.role === "admin";
  const { open: isOpen, closed: isFinished, early, qrValue } = useSessionWindow(meeting, session);
  const isCancelled = meeting?.status === "cancelled";
  const statusLabel =
    early && session
      ? `Buka pukul ${formatTimeWib(session.checkinOpensAt)}`
      : isFinished && !isCancelled
        ? "Absensi ditutup"
        : meeting
          ? meetingStatusLabel(meeting.status, session?.status)
          : "";

  const present = records.filter((item) => item.status === "present").length;
  const late = records.filter((item) => item.status === "late").length;
  const checkedIn = present + late;
  const excused = records.filter((item) => item.status === "excused").length;
  const notCheckedIn = Math.max(0, (meeting?.participantIds.length ?? 0) - checkedIn - excused);

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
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
        <h1 className="text-[22px] font-bold text-fb-ink">Pertemuan tidak ditemukan</h1>
        <Link href="/admin/meetings" className="text-[13px] font-bold text-fb-blue hover:underline">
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
    <div className="flex min-h-dvh flex-col bg-[#101d3b] px-4 py-4 text-white sm:px-[5vw]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden rounded-xl bg-white px-4 pt-2 pb-1 sm:block">
          <BrandLogo size="sm" />
        </div>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <Link
            className="inline-flex min-h-11 items-center gap-2 px-2 hover:underline"
            href={`/admin/attendance?meetingId=${meeting.id}`}
          >
            <ArrowLeft size={16} />
            Kembali
          </Link>
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/40 px-3 hover:bg-white/10"
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
            {isFullscreen ? "Keluar fullscreen" : "Mulai fullscreen"}
          </button>
        </div>
      </header>
      <main className="mx-auto grid w-full grid-cols-1 max-w-[1560px] flex-1 content-center items-center gap-6 py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-[5vw]">
        <section>
          <StatusBadge tone={early ? "mid" : isOpen ? "success" : "neutral"}>{statusLabel}</StatusBadge>
          <h1 className="mt-4 text-[clamp(1.8rem,3.8vw,4.5rem)] font-bold">{meeting.title}</h1>
          <p className="mt-3 text-base text-slate-200 xl:text-xl">
            {formatDayLongDateNoYear(meeting.startsAt)} ·{" "}
            {formatTimeRangeWib(meeting.startsAt, meeting.endsAt)}
          </p>
          {session?.backupTokenVisible && session.backupToken && canManage && (
            <div className="mt-5">
              <p className="text-slate-200">Token cadangan</p>
              <p className="text-3xl font-bold tracking-wider text-emerald-200 lg:text-4xl">
                {formatTokenDisplay(session.backupToken, state.settings.backupTokenLength)}
              </p>
            </div>
          )}
        </section>
        <section className="min-w-0 md:row-span-2 md:col-start-2 md:row-start-1">
          {canManage && qrValue ? (
            <div className="mx-auto max-w-[min(100%,65dvh)]">
              <QrCodeBox value={qrValue} size={760} />
              <p className="mt-4 text-center font-semibold sm:text-lg">
                Pindai lewat FlexMeet
                {session?.qrExpiresAt && ` · QR hingga ${formatTimeWib(session.qrExpiresAt)}`}
              </p>
            </div>
          ) : (
            <div className="space-y-5 rounded-xl border border-white/25 p-8 text-center">
              <ScanLine className="mx-auto size-14 text-slate-300" />
              <p className="text-xl">
                {isCancelled
                  ? "Pertemuan dibatalkan"
                  : isFinished
                    ? "Sesi absensi telah ditutup."
                    : isOpen
                      ? "QR tidak tersedia. Perbarui QR untuk melanjutkan."
                      : "QR belum tersedia. Buka absensi untuk memulai."}
              </p>
              {canOpenSession && (
                <Link className="action-alt" href={`/admin/attendance/open?meetingId=${meeting.id}`}>
                  Buka absensi
                </Link>
              )}
              {isFinished && !isCancelled && (
                <Link className="action-alt" href={`/admin/attendance?meetingId=${meeting.id}`}>
                  Lihat hasil akhir
                </Link>
              )}
            </div>
          )}
        </section>
        <section className="border-t border-white/25 pt-5">
          <p className="text-lg">
            <strong className="mr-2 text-3xl">
              {checkedIn} / {meeting.participantIds.length}
            </strong>{" "}
            sudah check-in
          </p>
          <p className="mt-2 text-slate-200">
            {present} tepat waktu · {late} terlambat · {excused} izin · {notCheckedIn}{" "}
            {isFinished ? "tanpa check-in atau izin" : "belum check-in"}
          </p>
          {canManage && (
            <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-blue-100">
              <button
                className="inline-flex min-h-11 items-center gap-2 hover:underline"
                disabled={busy}
                onClick={() => setPendingAction("token")}
              >
                <ShieldCheck size={16} />
                Buat token
              </button>
              <button
                className="inline-flex min-h-11 items-center gap-2 hover:underline"
                disabled={busy}
                onClick={() => setPendingAction("qr")}
              >
                <RefreshCw size={16} />
                Perbarui QR
              </button>
            </div>
          )}
        </section>
      </main>
      {canManage && pendingAction && (
        <ConfirmDialog
          open
          action={pendingAction === "qr" ? "regenerate-qr" : "regenerate-token"}
          title={pendingAction === "qr" ? "Perbarui QR check-in?" : "Buat token cadangan baru?"}
          description={
            pendingAction === "qr"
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
          consequence="Bagikan kode baru hanya kepada peserta yang berhak."
          loading={busy}
          onClose={() => !busy && setPendingAction(null)}
          onConfirm={runPendingAction}
        />
      )}
    </div>
  );
}
