"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  Camera,
  CameraOff,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  KeyRound,
  RefreshCw,
  ScanLine,
} from "lucide-react";
import { CheckinPanel } from "@/components/attendance/CheckinPanel";
import { Button } from "@/components/ui/Button";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { createQrReader, readQrImage } from "@/lib/qr/read";

function CameraPreview({
  facingMode,
  onRead,
  onError,
  onToggleFacing,
  canSwitchCamera,
}: {
  facingMode: "environment" | "user";
  onRead: (value: string) => void;
  onError: (message: string) => void;
  onToggleFacing: () => void;
  canSwitchCamera: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [playing, setPlaying] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [showHint, setShowHint] = useState(false);

  // The parent refreshes its server snapshot periodically. Keep callback
  // identities out of the stream lifetime to avoid reopening the camera.
  const callbacks = useRef({ onRead, onError });
  useEffect(() => {
    callbacks.current = { onRead, onError };
  });

  useEffect(() => {
    const video = videoRef.current!;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let hintTimer: number | undefined;
    let stopped = false;

    function stop() {
      stopped = true;
      window.clearTimeout(timer);
      window.clearTimeout(hintTimer);
      stream?.getTracks().forEach((track) => track.stop());
      trackRef.current = null;
      video.srcObject = null;
    }

    function fail(message: string) {
      if (stopped) return;
      stop();
      callbacks.current.onError(message);
    }

    function onVisibilityChange() {
      if (document.hidden) fail("Kamera dijeda. Aktifkan kembali untuk melanjutkan.");
    }

    async function start() {
      setPlaying(false);
      setTorchOn(false);
      setTorchSupported(false);
      setShowHint(false);

      if (!window.isSecureContext) {
        return fail("Buka FlexMeet melalui HTTPS agar kamera bisa digunakan.");
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        return fail("Browser ini tidak mendukung akses kamera. Pilih foto QR atau gunakan token.");
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
          },
        });
        if (stopped) return stop();
        const videoTrack = stream.getVideoTracks()[0] ?? null;
        trackRef.current = videoTrack;
        videoTrack?.addEventListener(
          "ended",
          () => fail("Kamera terputus. Aktifkan kembali."),
          { once: true }
        );
        const caps = videoTrack?.getCapabilities?.() as { torch?: boolean } | undefined;
        if (caps?.torch) setTorchSupported(true);

        video.srcObject = stream;
        const [read] = await Promise.all([createQrReader(), video.play()]);
        if (stopped) return;
        setPlaying(true);
        hintTimer = window.setTimeout(() => {
          if (!stopped) setShowHint(true);
        }, 5000);

        const scan = async () => {
          if (stopped) return;
          try {
            const code = video.readyState >= 2 ? await read(video) : null;
            if (stopped) return;
            if (code) {
              if (typeof navigator !== "undefined" && "vibrate" in navigator) {
                try {
                  navigator.vibrate(120);
                } catch {
                  // Ignore unsupported vibration.
                }
              }
              stop();
              callbacks.current.onRead(code);
              return;
            }
            timer = window.setTimeout(() => void scan(), 160);
          } catch {
            fail("Gambar kamera tidak terbaca. Coba pilih foto QR atau gunakan token.");
          }
        };
        void scan();
      } catch (error) {
        const reason = error instanceof Error ? error.name : "";
        fail(
          reason === "NotAllowedError"
            ? "Izin kamera ditolak. Ketuk ikon gembok di bilah alamat browser untuk mengizinkan kamera, lalu coba lagi."
            : reason === "NotFoundError"
              ? "Kamera tidak ditemukan pada perangkat ini. Pilih foto QR atau gunakan token cadangan."
              : "Kamera tidak dapat digunakan. Tutup aplikasi kamera lain lalu coba lagi."
        );
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    void start();
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [facingMode]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  return (
    <>
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full object-cover"
        muted
        playsInline
        autoPlay
        aria-label="Pratinjau kamera"
      />
      <p
        role="status"
        className="absolute top-3 left-3 inline-flex items-center gap-2 rounded-full bg-slate-950/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm"
      >
        <span
          className={`h-2 w-2 rounded-full ${playing ? "bg-emerald-400 animate-pulse" : "bg-amber-300"}`}
          aria-hidden
        />
        {playing ? "Kamera aktif · mencari QR" : "Menghubungkan kamera…"}
      </p>

      {/* Hardware controls: Torch & Switch Camera */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5">
        {torchSupported && (
          <button
            type="button"
            onClick={() => void toggleTorch()}
            aria-label={torchOn ? "Matikan lampu kilat" : "Nyalakan lampu kilat"}
            aria-pressed={torchOn}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/70 text-white backdrop-blur-sm transition-colors hover:bg-slate-900 cursor-pointer"
          >
            {torchOn ? <FlashlightOff size={16} /> : <Flashlight size={16} />}
          </button>
        )}
        {canSwitchCamera && (
          <button
            type="button"
            onClick={onToggleFacing}
            aria-label="Ganti kamera depan atau belakang"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/70 text-white backdrop-blur-sm transition-colors hover:bg-slate-900 cursor-pointer"
          >
            <RefreshCw size={15} />
          </button>
        )}
      </div>

      {playing && (
        <div
          className="animate-scan-line pointer-events-none absolute left-1/2 h-0.5 w-[56%] -translate-x-1/2 rounded-full bg-sky-300 shadow-[0_0_12px_rgba(125,211,252,0.95)]"
          aria-hidden
        />
      )}

      {showHint && (
        <p className="absolute bottom-3 inset-x-4 rounded-xl bg-slate-950/75 px-3 py-2 text-center text-[11.5px] text-slate-100 backdrop-blur-sm">
          Belum terbaca? Dekatkan kamera, pastikan cahaya cukup, atau pilih foto QR.
        </p>
      )}
    </>
  );
}

function Scanner({ meetingId }: { meetingId: string }) {
  const { checkinWithQr, refresh } = useFlexMeet();
  const router = useRouter();
  const [camera, setCamera] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  const pending = useRef(false);

  useEffect(() => {
    mounted.current = true;
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const cams = devices.filter((d) => d.kind === "videoinput");
          if (mounted.current) setCanSwitchCamera(cams.length > 1);
        })
        .catch(() => {});
    }
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(source: File | string) {
    if (pending.current) return;
    pending.current = true;
    setCamera(false);
    setError("");
    setBusy(true);
    try {
      let value: string | null;
      try {
        value = typeof source === "string" ? source : await readQrImage(source);
      } catch {
        return setError("Foto tidak terbaca. Gunakan gambar PNG, JPG, atau WebP yang jelas.");
      }
      if (!mounted.current) return;
      if (!value) {
        return setError(
          "Kode QR tidak ditemukan pada gambar. Pastikan keempat sudut kode terlihat jelas."
        );
      }
      // Never navigate to a scanned URL or submit unrelated QR contents.
      if (!/^FLEXBOX-QR-[a-zA-Z0-9_-]{1,200}$/.test(value)) {
        return setError("Kode ini bukan QR absensi FlexMeet. Pindai kode resmi dari admin.");
      }
      const result = await checkinWithQr(value, meetingId);
      router.replace(`/checkin/success?method=qr&recordId=${encodeURIComponent(result.record.id)}`);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : err instanceof Error ? err.message : "";
      if (code === "ALREADY_CHECKED_IN" || code === "SESSION_CLOSED") await refresh();
      setError(
        code === "TOKEN_INVALID"
          ? "QR tidak cocok. Pindai kode terbaru yang ditampilkan admin."
          : code === "TOKEN_EXPIRED"
            ? "QR ini sudah kedaluwarsa. Minta admin menampilkan kode QR terbaru."
            : code === "SESSION_MISMATCH"
              ? "QR ini milik pertemuan lain. Pastikan kamu memilih pertemuan yang tepat."
              : err instanceof TypeError
                ? "Koneksi terputus. Periksa rekap kehadiran sebelum mencoba lagi."
                : apiErrorMessage(err)
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[28px] font-bold tracking-tight text-fb-ink">
          {camera ? "Posisikan kode QR" : "Pindai kode QR"}
        </h1>
        <p className="mt-1 text-sm text-fb-ink-secondary">
          Arahkan kamera ke kode dari admin untuk mencatat kehadiran.
        </p>
      </div>

      <div className="relative flex h-[clamp(240px,38svh,360px)] items-center justify-center overflow-hidden rounded-2xl bg-[#0F203D] text-white shadow-inner">
        {camera ? (
          <CameraPreview
            facingMode={facingMode}
            canSwitchCamera={canSwitchCamera}
            onToggleFacing={() =>
              setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))
            }
            onRead={submit}
            onError={(message) => {
              setCamera(false);
              setError(message);
            }}
          />
        ) : (
          <div className="relative z-10 max-w-[176px] px-3 text-center">
            <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-sky-200">
              <ScanLine className="h-5 w-5" aria-hidden />
            </div>
            <p role="status" className="text-[13px] font-semibold text-slate-100">
              {busy ? "Memverifikasi kode QR…" : "Kamera belum aktif"}
            </p>
            {!busy && (
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Ketuk tombol di bawah untuk mulai memindai
              </p>
            )}
          </div>
        )}
        <span
          className={`pointer-events-none absolute aspect-square h-[64%] rounded-2xl border-2 transition-colors ${
            camera ? "border-sky-300/90" : "border-white/30"
          } shadow-[0_0_0_500px_rgba(15,23,42,.28)]`}
          aria-hidden
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden />
          <span>{error}</span>
        </div>
      )}

      <Button
        fullWidth
        disabled={busy}
        leftIcon={camera ? <CameraOff size={18} /> : <Camera size={18} />}
        onClick={() => {
          setError("");
          setCamera(!camera);
        }}
      >
        {camera ? "Matikan kamera" : "Aktifkan kamera"}
      </Button>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Button
          variant="secondary"
          fullWidth
          disabled={busy}
          leftIcon={<ImagePlus size={17} />}
          onClick={() => {
            setCamera(false);
            input.current?.click();
          }}
        >
          Pilih foto QR
        </Button>
        <input
          type="file"
          aria-label="Foto kode QR"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          ref={input}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            if (
              !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
              file.size > 12 * 1024 * 1024
            ) {
              return setError("Pilih foto PNG, JPG, atau WebP hingga 12 MB.");
            }
            void submit(file);
          }}
        />
        <Link
          href={`/token?meetingId=${encodeURIComponent(meetingId)}`}
          className="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-[8px] border border-fb-border bg-white px-4 text-[14px] font-bold text-fb-ink transition-colors hover:bg-fb-slate-muted"
        >
          <KeyRound size={17} /> Gunakan token
        </Link>
      </div>
      <p className="text-center text-xs text-fb-ink-secondary">
        Foto diproses lokal di perangkatmu. Hanya kode QR yang dikirim ke server.
      </p>
    </div>
  );
}

export default function ScanPage() {
  return <CheckinPanel title="Scan QR">{(id) => <Scanner meetingId={id} />}</CheckinPanel>;
}
