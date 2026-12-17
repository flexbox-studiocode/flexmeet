"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Camera, CameraOff, ImagePlus, KeyRound, ScanLine } from "lucide-react";
import { CheckinPanel } from "@/components/attendance/CheckinPanel";
import { Button } from "@/components/ui/Button";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { createQrReader, readQrImage } from "@/lib/qr/read";

function CameraPreview({
  onRead,
  onError,
}: {
  onRead: (value: string) => void;
  onError: (message: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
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
    let stopped = false;

    function stop() {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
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
      if (!window.isSecureContext) return fail("Buka FlexMeet melalui HTTPS agar kamera bisa digunakan.");
      if (!navigator.mediaDevices?.getUserMedia) return fail("Browser ini tidak mendukung akses kamera.");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
        });
        if (stopped) return stop();
        stream.getVideoTracks()[0]?.addEventListener("ended", () => fail("Kamera terputus. Aktifkan kembali."), { once: true });
        video.srcObject = stream;
        const [read] = await Promise.all([createQrReader(), video.play()]);
        if (stopped) return;
        setPlaying(true);
        const scan = () => {
          if (stopped) return;
          try {
            const code = video.readyState >= 2 ? read(video) : null;
            if (code) {
              stop();
              callbacks.current.onRead(code);
              return;
            }
            timer = window.setTimeout(scan, 180);
          } catch {
            fail("Gambar kamera tidak terbaca. Coba pilih foto QR.");
          }
        };
        scan();
      } catch (error) {
        const reason = error instanceof Error ? error.name : "";
        fail(reason === "NotAllowedError"
          ? "Kamera tidak diizinkan. Buka pengaturan situs untuk memberi izin."
          : reason === "NotFoundError"
            ? "Kamera tidak ditemukan. Pilih foto QR atau gunakan token."
            : "Kamera tidak dapat digunakan. Tutup aplikasi kamera lain lalu coba lagi.");
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    void start();
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return (
    <>
      <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" muted playsInline autoPlay aria-label="Pratinjau kamera" />
      <p role="status" className="absolute top-3 rounded-full bg-black/65 px-3 py-1.5 text-xs text-white">
        {playing ? "Kamera aktif" : "Menunggu kamera…"}
      </p>
    </>
  );
}

function Scanner({ meetingId }: { meetingId: string }) {
  const { checkinWithQr, refresh } = useFlexMeet();
  const router = useRouter();
  const [camera, setCamera] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  const pending = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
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
        return setError("Foto tidak terbaca. Gunakan gambar PNG atau JPG yang jelas.");
      }
      if (!mounted.current) return;
      if (!value) return setError("QR tidak ditemukan. Pastikan keempat sudut kode terlihat jelas.");
      // Never navigate to a scanned URL or submit unrelated QR contents.
      if (!/^FLEXBOX-QR-[a-zA-Z0-9_-]{1,200}$/.test(value)) {
        return setError("Kode ini bukan QR absensi FlexMeet. Pindai kode dari admin.");
      }
      const result = await checkinWithQr(value, meetingId);
      router.replace(`/checkin/success?method=qr&recordId=${encodeURIComponent(result.record.id)}`);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : err instanceof Error ? err.message : "";
      if (code === "ALREADY_CHECKED_IN" || code === "SESSION_CLOSED") await refresh();
      setError(code === "TOKEN_INVALID"
        ? "QR tidak cocok. Pindai kode terbaru dari admin."
        : err instanceof TypeError
          ? "Koneksi terputus. Periksa rekap sebelum mencoba lagi."
          : apiErrorMessage(err));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[28px] font-bold tracking-tight">
          {camera ? "Posisikan kode QR" : "Pindai kode QR"}
        </h1>
        <p className="mt-1 text-sm text-fb-ink-secondary">
          Arahkan kamera ke kode dari admin untuk mencatat kehadiran.
        </p>
      </div>

      <div className="relative flex h-[clamp(220px,35svh,360px)] items-center justify-center overflow-hidden rounded-2xl bg-[#102e32] text-white">
        {camera ? (
          <CameraPreview onRead={submit} onError={(message) => { setCamera(false); setError(message); }} />
        ) : (
          <div className="text-center">
            <ScanLine className="mx-auto mb-3 h-9 w-9 text-teal-200" aria-hidden />
            <p role="status" className="text-sm">{busy ? "Memeriksa QR…" : "Kamera belum aktif"}</p>
          </div>
        )}
        <span className="pointer-events-none absolute aspect-square h-[68%] rounded-2xl border-2 border-teal-200/90 shadow-[0_0_0_500px_rgba(0,0,0,.15)]" aria-hidden />
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <Button
        fullWidth
        disabled={busy}
        leftIcon={camera ? <CameraOff size={18} /> : <Camera size={18} />}
        onClick={() => { setError(""); setCamera(!camera); }}
      >
        {camera ? "Matikan kamera" : "Aktifkan kamera"}
      </Button>
      <div className="flex flex-wrap gap-2">
        <Button
          className="grow"
          variant="secondary"
          disabled={busy}
          leftIcon={<ImagePlus size={17} />}
          onClick={() => { setCamera(false); input.current?.click(); }}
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
            if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) {
              return setError("Pilih foto PNG, JPG atau WebP hingga 12 MB.");
            }
            void submit(file);
          }}
        />
        <Link href={`/token?meetingId=${encodeURIComponent(meetingId)}`} className="flex min-h-12 grow items-center justify-center gap-2 rounded-xl border border-fb-border bg-white px-3 text-sm font-bold">
          <KeyRound size={17} /> Gunakan token
        </Link>
      </div>
      <p className="text-center text-xs text-fb-ink-secondary">Foto diproses di perangkatmu. Hanya kode yang dikirim.</p>
    </div>
  );
}

export default function ScanPage() {
  return <CheckinPanel title="Scan QR">{(id) => <Scanner meetingId={id} />}</CheckinPanel>;
}
