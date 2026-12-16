"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import {
  formatDayLongDateNoYear,
  formatTimeRangeWib,
  formatTimeWib,
  meetingStatusLabel,
} from "@/lib/format";

const POLL_MS = 15_000;

export default function MeetingPresentationPage() {
  const params = useParams<{ id: string }>();
  const {
    state,
    hydrated,
    currentUser,
    refresh,
    regenerateSessionQr,
    generateBackupToken,
    showToast,
  } = useFlexMeet();

  const meetingId = String(params?.id ?? "");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<"qr" | "token" | null>(null);
  const pollRef = useRef<number | null>(null);

  const meeting = useMemo(
    () => state.meetings.find((item) => item.id === meetingId) ?? null,
    [state.meetings, meetingId]
  );
  const session = useMemo(
    () => state.attendanceSessions.find((item) => item.meetingId === meetingId) ?? null,
    [state.attendanceSessions, meetingId]
  );
  const records = useMemo(
    () => state.attendanceRecords.filter((item) => item.meetingId === meetingId),
    [state.attendanceRecords, meetingId]
  );

  const isAdmin = currentUser?.role === "admin";
  const isOpen = session?.status === "open";
  const isCancelled = meeting?.status === "cancelled";
  const isFinished = meeting?.status === "completed" || session?.status === "closed";
  const statusLabel =
    meeting ? meetingStatusLabel(meeting.status, session?.status) : "";

  const present = records.filter((item) => item.status === "present").length;
  const late = records.filter((item) => item.status === "late").length;
  const checkedIn = present + late;
  const notCheckedIn = Math.max(0, (meeting?.participantIds.length ?? 0) - checkedIn);

  // Live statistics only while a session is open. Polling stops as soon as
  // the session closes, the meeting finishes, or the page unmounts.
  useEffect(() => {
    if (!hydrated || !isAdmin || !isOpen) return;
    pollRef.current = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void refresh();
    }, POLL_MS);
    return () => {
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, [hydrated, isAdmin, isOpen, refresh]);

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
        await document.documentElement.requestFullscreen?.();
      }
    } catch {
      // Fullscreen API unavailable/denied: stay in the normal view.
    }
  }, []);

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
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#d8e2f2] border-t-[#183a71]" />
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-white px-6 text-center">
        <h1 className="text-[22px] font-bold text-[#162644]">
          Pertemuan tidak ditemukan
        </h1>
        <Link
          href="/admin/meetings"
          className="text-[13px] font-bold text-[#2052a0] hover:underline"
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
    <div className="min-h-screen w-full bg-white">
      <div className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col gap-6 p-5 sm:p-8 lg:p-12">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <BrandLogo size="sm" />
          <div className="flex items-center gap-2">
            <Link
              href="/admin/meetings"
              className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
            >
              <ArrowLeft className="h-4 w-4" /> Kembali
            </Link>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff] cursor-pointer"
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
          <div className="flex flex-col items-center justify-center rounded-[16px] border border-[#d8e2f2] bg-white p-6 text-center sm:p-10">
            <h1 className="text-[28px] font-bold leading-tight text-[#162644] sm:text-[38px]">
              {meeting.title}
            </h1>
            <p className="mt-2 text-[15px] text-[#4a5d7a]">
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

            <div className="mt-8 flex min-h-[300px] w-full items-center justify-center">
              {canManage && session?.qrCodeValue ? (
                <QrCodeBox value={session.qrCodeValue} size={340} />
              ) : isOpen && session?.qrCodeValue ? (
                <QrCodeBox value={session.qrCodeValue} size={340} />
              ) : (
                <div className="flex max-w-[420px] flex-col items-center gap-3 text-center">
                  <ScanLine className="h-12 w-12 text-[#8aa2c4]" strokeWidth={1.6} />
                  <p className="text-[16px] font-bold text-[#162644]">
                    {isCancelled
                      ? "Pertemuan dibatalkan — QR tidak tersedia."
                      : isFinished
                        ? "Sesi absensi telah ditutup. Presentasi bersifat read-only."
                        : "QR belum tersedia. Buka kontrol absensi untuk memulai."}
                  </p>
                  {canOpenSession && (
                    <Link
                      href={`/admin/attendance/open?meetingId=${meeting.id}`}
                      className="inline-flex h-[42px] items-center gap-2 rounded-[8px] bg-[#183a71] px-5 text-[13px] font-bold text-white transition-colors hover:bg-[#122d59]"
                    >
                      <ScanLine className="h-4 w-4" /> Buka absensi
                    </Link>
                  )}
                </div>
              )}
            </div>

            {isOpen && session?.qrExpiresAt && (
              <p className="mt-3 text-[13px] font-bold text-[#4a5d7a]">
                QR berlaku sampai {formatTimeWib(session.qrExpiresAt)}
              </p>
            )}

            {canManage && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingAction("qr")}
                  className="inline-flex h-[40px] items-center gap-2 rounded-[8px] bg-[#183a71] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#122d59] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" /> Perbarui QR
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingAction("token")}
                  className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff] disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" /> Buat token
                </button>
              </div>
            )}
          </div>

          {/* Statistics panel */}
          <aside className="flex flex-col gap-4 rounded-[16px] border border-[#d8e2f2] bg-[#f8fbff] p-6">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-[#4a5d7a]">
                Status check-in
              </p>
              <p className="mt-1 text-[22px] font-bold text-[#162644]">{statusLabel}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <StatCard label="Peserta" value={meeting.participantIds.length} />
              <StatCard label="Sudah check-in" value={checkedIn} />
              <StatCard label="Hadir" value={present} />
              <StatCard label="Terlambat" value={late} />
              <StatCard label="Belum check-in" value={notCheckedIn} />
            </div>

            {session?.backupTokenVisible && session?.backupToken && canManage && (
              <div className="rounded-[10px] border border-[#d8e2f2] bg-white p-4">
                <p className="text-[12px] font-bold text-[#4a5d7a]">
                  Token cadangan
                </p>
                <p className="mt-1 text-[22px] font-bold tracking-[0.15em] text-[#162644]">
                  {session.backupToken}
                </p>
              </div>
            )}

            {(isFinished || isCancelled) && (
              <p className="rounded-[10px] border border-[#d8e2f2] bg-white p-4 text-[12.5px] text-[#4a5d7a]">
                Presentasi bersifat read-only. QR dan token tidak dapat dibuat
                atau diperbarui setelah sesi ditutup.
              </p>
            )}

            {isOpen && (
              <p className="text-[12px] text-[#4a5d7a]">
                Statistik diperbarui otomatis setiap {POLL_MS / 1000} detik.
              </p>
            )}
          </aside>
        </section>
      </div>

      {pendingAction && (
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
    <div className="rounded-[10px] border border-[#d8e2f2] bg-white p-4">
      <p className="text-[11.5px] text-[#4a5d7a]">{label}</p>
      <p className="mt-1 text-[26px] font-bold leading-none text-[#162644]">
        {value}
      </p>
    </div>
  );
}
