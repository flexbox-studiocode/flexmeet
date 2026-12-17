"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ScanLine } from "lucide-react";
import { CheckinPanel } from "@/components/attendance/CheckinPanel";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { ApiError, apiErrorMessage } from "@/lib/api/client";

function TokenForm({ meetingId }: { meetingId: string }) {
  const router = useRouter();
  const { state, checkinWithToken, refresh } = useFlexMeet();
  const tokenLength = Math.min(12, Math.max(6, state.settings.backupTokenLength || 8));
  const [digits, setDigits] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (!new RegExp(`^\\d{${tokenLength}}$`).test(digits)) {
      return setError(`Masukkan tepat ${tokenLength} digit dari admin.`);
    }
    setError("");
    setSubmitting(true);
    try {
      const result = await checkinWithToken(digits, meetingId);
      router.replace(`/checkin/success?method=token&recordId=${encodeURIComponent(result.record.id)}`);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : err instanceof Error ? err.message : "";
      if (code === "ALREADY_CHECKED_IN" || code === "SESSION_CLOSED") await refresh();
      if (code === "TOKEN_EXPIRED") {
        setError("Token ini sudah kedaluwarsa. Minta kode baru dari admin.");
      } else if (code === "TOKEN_INVALID") {
        setError(`Token tidak cocok. Periksa kembali kode ${tokenLength} digit dari admin.`);
      } else {
        setError(err instanceof TypeError
          ? "Koneksi terputus. Periksa rekap sebelum mencoba lagi."
          : apiErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="p-5 sm:p-7">
      <h1 className="text-[26px] font-bold leading-tight tracking-tight">Check-in pakai token</h1>
      <p className="mt-2 text-sm text-fb-ink-secondary">Minta kode {tokenLength} digit dari admin pertemuan.</p>
      <form onSubmit={confirm} noValidate className="mt-6">
        <label htmlFor="backup-token-input" className="block text-sm font-bold">
          Token cadangan
        </label>
        <input
          id="backup-token-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={digits}
          onChange={(event) => {
            setDigits(event.target.value.replace(/\s+/g, ""));
            setError("");
          }}
          placeholder={"0".repeat(tokenLength)}
          aria-label={`Token cadangan ${tokenLength} digit`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "token-error" : undefined}
          disabled={submitting}
          className="mt-2 h-16 w-full rounded-xl border border-fb-border bg-white px-2 text-center text-xl font-bold tracking-[0.12em] tabular-nums placeholder:text-slate-300 aria-invalid:border-red-700"
        />
        {error && <p id="token-error" role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
        <Button type="submit" className="mt-6" fullWidth disabled={submitting}>
          {submitting ? "Memverifikasi…" : "Konfirmasi check-in"}
        </Button>
      </form>
      <Link href={`/scan?meetingId=${encodeURIComponent(meetingId)}`} className="mt-2 flex min-h-12 items-center justify-center gap-2 text-sm font-bold text-fb-blue">
        <ScanLine size={18} /> Pindai kode QR
      </Link>
    </Card>
  );
}

export default function TokenPage() {
  return <CheckinPanel title="Input token">{(id) => <TokenForm meetingId={id} />}</CheckinPanel>;
}
