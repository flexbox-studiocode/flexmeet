"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Clock, KeyRound, ScanLine } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InfoBanner } from "@/components/ui/InfoBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { isMockMode } from "@/lib/api/service";
import { formatScheduleInline, formatTimeWib } from "@/lib/format";

type ScanViewState =
  | "idle"
  | "active"
  | "camera-denied"
  | "already-checked-in"
  | "closed"
  | "restricted";

// Native Barcode Detection API (Chromium/Android). No external decoder needed;
// browsers without it fall back to the backup token flow.
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

function getBarcodeDetector(): BarcodeDetectorCtor | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
    .BarcodeDetector ?? null;
}

function ScanQrContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const stateParam = searchParams.get("state") as ScanViewState | null;
  const {
    state,
    currentUser,
    activeMeeting,
    activeSession,
    checkinWithQr,
    showToast,
  } = useFlexMeet();

  const member = currentUser?.role === "member" ? currentUser : null;

  const existingRecord =
    activeMeeting && member
      ? state.attendanceRecords.find(
          (r) =>
            r.meetingId === activeMeeting.id &&
            r.userId === member.id &&
            (r.status === "present" || r.status === "late")
        )
      : undefined;

  const isNotParticipant =
    activeMeeting && member
      ? !activeMeeting.participantIds.includes(member.id)
      : false;
  const isClosed = !activeSession || activeSession.status !== "open";

  const derivedState: ScanViewState =
    stateParam ||
    (existingRecord
      ? "already-checked-in"
      : isNotParticipant
        ? "restricted"
        : isClosed
          ? "closed"
          : "idle");

  const [viewState, setViewState] = useState<ScanViewState>(derivedState);
  const [submitting, setSubmitting] = useState(false);
  const [hasLiveStream, setHasLiveStream] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // Keep the latest check-in callback in a ref so the scan loop does not restart
  // on every provider re-render.
  const checkinRef = useRef(checkinWithQr);
  checkinRef.current = checkinWithQr;

  useEffect(() => {
    setViewState(derivedState);
  }, [derivedState]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Attempt native QR detection when a live stream is available.
  useEffect(() => {
    if (!hasLiveStream || viewState !== "active") return;
    const detectorCtor = getBarcodeDetector();
    if (!detectorCtor) return;
    const detector = new detectorCtor({ formats: ["qr_code"] });
    let rafId: number | null = null;
    const scan = () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      rafId = requestAnimationFrame(() => {
        detector
          .detect(video)
          .then((results) => {
            if (results.length && results[0].rawValue) {
              // First detected QR wins; cancel further scans.
              cancelAnimationFrame(rafId!);
              rafId = null;
              setSubmitting(true);
              checkinRef.current(results[0].rawValue, activeMeeting?.id)
                .then(() => {
                  if (streamRef.current) {
                    streamRef.current.getTracks().forEach((t) => t.stop());
                  }
                  router.push("/checkin/success?method=qr");
                })
                .catch((err) => {
                  const code = err instanceof Error ? err.message : "";
                  if (code === "ALREADY_CHECKED_IN") {
                    setViewState("already-checked-in");
                  } else if (code === "SESSION_CLOSED") {
                    setViewState("closed");
                  } else if (code === "NOT_PARTICIPANT" || code === "SUSPENDED") {
                    setViewState("restricted");
                  } else {
                    showToast(
                      "Gagal memproses QR",
                      "Silakan coba lagi atau gunakan token."
                    );
                  }
                })
                .finally(() => setSubmitting(false));
            } else {
              rafId = requestAnimationFrame(scan);
            }
          })
          .catch(() => {
            // Swallow decoder errors; keep looping.
            rafId = requestAnimationFrame(scan);
          });
      });
    };
    rafId = requestAnimationFrame(scan);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [hasLiveStream, viewState, activeMeeting?.id, router, showToast]);

  const activateCamera = async () => {
    if (
      typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function"
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        streamRef.current = stream;
        setHasLiveStream(true);
        setViewState("active");
        requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "NotAllowedError") {
          setViewState("camera-denied");
          return;
        }
        // Fallback smoothly to active scanner simulation when no physical webcam exists (desktop/headless)
        setHasLiveStream(false);
        setViewState("active");
        return;
      }
    }
    setHasLiveStream(false);
    setViewState("active");
  };

  const handleSimulateScan = async () => {
    setSubmitting(true);
    try {
      const credential =
        activeSession?.qrCodeValue || "FLEXBOX-QR-SYNC-DEC05-A9F3K2";
      await checkinWithQr(credential, activeMeeting?.id);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      router.push("/checkin/success?method=qr");
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "ALREADY_CHECKED_IN") {
        setViewState("already-checked-in");
      } else if (code === "SESSION_CLOSED") {
        setViewState("closed");
      } else if (code === "NOT_PARTICIPANT" || code === "SUSPENDED") {
        setViewState("restricted");
      } else {
        showToast("Gagal memproses QR", "Silakan coba lagi atau gunakan token.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const meetingTitle = activeMeeting?.title || "Belum ada sesi absensi aktif";
  const meetingSchedule = activeMeeting
    ? formatScheduleInline(activeMeeting.startsAt)
    : "—";
  const closeLimit = activeMeeting
    ? formatTimeWib(activeMeeting.checkinClosesAt)
    : "—";

  if (!member) return null;

  // 1:467 — Kamera tidak diizinkan
  if (viewState === "camera-denied") {
    return (
      <div>
        <MemberHeader title="Kamera tidak diizinkan" backHref="/dashboard" />
        <main className="px-5 pt-6">
          <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Kamera tidak diizinkan
          </h2>

          <Card className="mt-5 flex items-center justify-between gap-3 px-3.5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
                <Clock className="h-[16px] w-[16px]" strokeWidth={1.9} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-[#162644]">
                  {meetingTitle}
                </p>
                <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                  {meetingSchedule}
                </p>
              </div>
            </div>
            <StatusBadge tone="blue">Dibuka</StatusBadge>
          </Card>

          <InfoBanner
            tone="neutral"
            className="mt-4"
            title="Check-in belum diproses"
            description="Izinkan akses kamera di pengaturan browser, atau gunakan token dari admin."
          />

          <div className="mt-6 space-y-3">
            <Link href="/token" className="block">
              <Button fullWidth>Gunakan token</Button>
            </Link>
            <Button
              variant="secondary"
              fullWidth
              leftIcon={<ScanLine className="h-[15px] w-[15px]" />}
              onClick={activateCamera}
            >
              Coba aktifkan kamera
            </Button>
          </div>
        </main>
      </div>
    );
  }

  // 1:506 — Sudah check-in
  if (viewState === "already-checked-in") {
    const checkedTime = existingRecord?.checkedInAt
      ? formatTimeWib(existingRecord.checkedInAt)
      : "09.08 WIB";
    return (
      <div>
        <MemberHeader title="Sudah check-in" backHref="/dashboard" />
        <main className="px-5 pt-6">
          <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Sudah check-in
          </h2>

          <Card className="mt-5 flex items-center justify-between gap-3 px-3.5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
                <Clock className="h-[16px] w-[16px]" strokeWidth={1.9} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-[#162644]">
                  {meetingTitle}
                </p>
                <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                  {meetingSchedule}
                </p>
              </div>
            </div>
            <StatusBadge tone="blue">
              {existingRecord?.status === "late" ? "Terlambat" : "Hadir"}
            </StatusBadge>
          </Card>

          <InfoBanner
            tone="blue"
            className="mt-4"
            title="Kehadiran terkonfirmasi"
            description={`Kehadiran sudah tercatat pukul ${checkedTime}.`}
          />

          <div className="mt-6">
            <Link href="/attendance" className="block">
              <Button fullWidth>Lihat rekap absensi</Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  // 1:541 — Absensi ditutup
  if (viewState === "closed") {
    return (
      <div>
        <MemberHeader title="Absensi ditutup" backHref="/dashboard" />
        <main className="px-5 pt-6">
          <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Absensi ditutup
          </h2>

          <Card className="mt-5 flex items-center justify-between gap-3 px-3.5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
                <Clock className="h-[16px] w-[16px]" strokeWidth={1.9} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-[#162644]">
                  {meetingTitle}
                </p>
                <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                  {meetingSchedule}
                </p>
              </div>
            </div>
            <StatusBadge tone="neutral">Ditutup</StatusBadge>
          </Card>

          <InfoBanner
            tone="neutral"
            className="mt-4"
            title="Check-in belum diproses"
            description={`Jendela check-in berakhir pukul ${closeLimit}.`}
          />

          <div className="mt-6">
            <Link href="/dashboard" className="block">
              <Button fullWidth>Kembali ke beranda</Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  // 1:576 — Akses check-in terbatas
  if (viewState === "restricted") {
    return (
      <div>
        <MemberHeader title="Akses check-in terbatas" backHref="/dashboard" />
        <main className="px-5 pt-6">
          <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Akses check-in terbatas
          </h2>

          <Card className="mt-5 flex items-center justify-between gap-3 px-3.5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
                <Clock className="h-[16px] w-[16px]" strokeWidth={1.9} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-[#162644]">
                  {meetingTitle}
                </p>
                <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                  {meetingSchedule}
                </p>
              </div>
            </div>
            <StatusBadge tone="blue">Dibuka</StatusBadge>
          </Card>

          <InfoBanner
            tone="neutral"
            className="mt-4"
            title="Check-in belum diproses"
            description="Akunmu belum terdaftar sebagai peserta. Hubungi admin jika ada kesalahan."
          />

          <div className="mt-6">
            <Link href="/dashboard" className="block">
              <Button fullWidth>Kembali ke beranda</Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  // 1:101 — Kamera aktif
  if (viewState === "active") {
    return (
      <div>
        <MemberHeader title="Scan QR" backHref="/dashboard" />
        <main className="px-5 pt-6">
          <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Posisikan kode QR
          </h2>
          <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
            Pastikan seluruh kode terlihat di dalam kotak.
          </p>

          <div className="relative mt-5 flex h-[315px] w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#183a71]">
            {hasLiveStream && (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="absolute inset-0 h-full w-full object-cover opacity-55"
              />
            )}
            <div className="absolute left-3.5 top-3.5 z-10">
              <StatusBadge tone="blueLight" minWidth={false} className="px-3">
                Kamera aktif
              </StatusBadge>
            </div>

            <div className="relative z-10 flex h-[200px] w-[200px] items-center justify-center rounded-[4px] border border-[#bedaff]/60 bg-[#122e5c]/40">
              <ScanLine
                className="h-[32px] w-[32px] text-[#bedaff]"
                strokeWidth={1.8}
              />
              <div className="animate-scan-line absolute inset-x-0 h-[2px] bg-white/90" />
            </div>
          </div>

          <div className="mt-6 space-y-3">
            {isMockMode && (
              <Button
                fullWidth
                disabled={submitting}
                onClick={handleSimulateScan}
                className="relative"
              >
                <ScanLine
                  className="absolute left-4 h-[15px] w-[15px]"
                  strokeWidth={2}
                />
                <span>
                  {submitting ? "Memproses check-in..." : "Simulasikan pemindaian"}
                </span>
              </Button>
            )}

            <Link
              href="/token"
              className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
            >
              <KeyRound
                className="absolute left-4 h-[15px] w-[15px]"
                strokeWidth={2}
              />
              <span>Gunakan token</span>
            </Link>
          </div>

          <p className="mt-5 text-[12px] text-[#4a5d7a]">
            Jika kamera diblokir, izinkan dari pengaturan browser.
          </p>
        </main>
      </div>
    );
  }

  // 1:59 — Default Scan QR (Kamera belum aktif)
  return (
    <div>
      <MemberHeader title="Scan QR" backHref="/dashboard" />
      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Pindai kode QR
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Arahkan kamera ke kode dari admin.
        </p>

        {/* Camera preview placeholder box matching Figma 1:59 */}
        <div className="relative mt-5 flex h-[315px] w-full flex-col items-center justify-center rounded-[12px] bg-[#183a71] px-6 text-center">
          {/* Corner markers */}
          <span className="absolute left-[56px] top-[48px] h-[24px] w-[24px] border-l-[3px] border-t-[3px] border-[#bedaff]" />
          <span className="absolute right-[56px] top-[48px] h-[24px] w-[24px] border-r-[3px] border-t-[3px] border-[#bedaff]" />
          <span className="absolute bottom-[68px] left-[56px] h-[24px] w-[24px] border-b-[3px] border-l-[3px] border-[#bedaff]" />
          <span className="absolute bottom-[68px] right-[56px] h-[24px] w-[24px] border-b-[3px] border-r-[3px] border-[#bedaff]" />

          <ScanLine
            className="h-[32px] w-[32px] text-[#bedaff]"
            strokeWidth={1.8}
          />
          <p className="mt-4 text-[13px] text-[#deebff]">Kamera belum aktif</p>
          <p className="absolute bottom-4 text-[11px] text-[#bedaff]/90">
            Berikan izin kamera melalui browser.
          </p>
        </div>

        <div className="mt-6 space-y-3">
          <Button
            fullWidth
            onClick={activateCamera}
            className="relative"
          >
            <ScanLine
              className="absolute left-4 h-[15px] w-[15px]"
              strokeWidth={2}
            />
            <span>Aktifkan kamera</span>
          </Button>

          <Link
            href="/token"
            className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
          >
            <KeyRound
              className="absolute left-4 h-[15px] w-[15px]"
              strokeWidth={2}
            />
            <span>Gunakan token</span>
          </Link>
        </div>

        <p className="mt-5 text-center text-[12px] text-[#4a5d7a]">
          Batas check-in {closeLimit}
        </p>
      </main>
    </div>
  );
}

export default function ScanQrPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d8e2f2] border-t-[#183a71]" />
        </div>
      }
    >
      <ScanQrContent />
    </Suspense>
  );
}
