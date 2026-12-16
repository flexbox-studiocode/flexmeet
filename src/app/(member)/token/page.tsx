"use client";

import React, { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Clock } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InfoBanner } from "@/components/ui/InfoBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { isMockMode } from "@/lib/api/service";
import {
  formatScheduleInline,
  formatTimeWib,
  formatTokenSpaced,
} from "@/lib/format";

function TokenCheckinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialExpired = isMockMode && searchParams.get("state") === "expired";

  const { state, activeMeeting, activeSession, checkinWithToken } = useFlexMeet();
  const tokenLength = Math.min(12, Math.max(6, state.settings.backupTokenLength || 8));
  const defaultToken = isMockMode ? activeSession?.backupToken || "48271904" : "";

  const [rawDigits, setRawDigits] = useState(
    initialExpired ? "60271904" : defaultToken
  );
  const [expiredMode, setExpiredMode] = useState(initialExpired);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const meetingTitle = activeMeeting?.title || "Belum ada sesi absensi aktif";
  const meetingSchedule = activeMeeting
    ? formatScheduleInline(activeMeeting.startsAt)
    : "—";
  const closeLimit = activeMeeting
    ? formatTimeWib(activeMeeting.checkinClosesAt)
    : "—";

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = e.target.value.replace(/\D/g, "").slice(0, 12);
    setRawDigits(clean);
    setExpiredMode(false);
    setErrorMsg(null);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (rawDigits.length < 6 || rawDigits.length > 12) {
      setErrorMsg(`Masukkan ${tokenLength} digit token cadangan dari admin.`);
      return;
    }

    setSubmitting(true);
    try {
      await checkinWithToken(rawDigits, activeMeeting?.id);
      router.push("/checkin/success?method=token");
    } catch (err) {
      const apiErr = err as { code?: string; message?: string } & ApiError;
      const code = apiErr.code ?? apiErr.message ?? "";
      if (code === "TOKEN_EXPIRED") {
        setExpiredMode(true);
      } else if (code === "TOKEN_INVALID") {
        setErrorMsg(
          "Token tidak cocok. Periksa kembali kode 8 digit dari admin pertemuan."
        );
      } else if (code === "ALREADY_CHECKED_IN") {
        router.push("/scan?state=already-checked-in");
      } else if (code === "SESSION_CLOSED") {
        router.push("/scan?state=closed");
      } else if (code === "NOT_PARTICIPANT" || code === "SUSPENDED") {
        router.push("/scan?state=restricted");
      } else if (code === "SESSION_CLOSED") {
        router.push("/scan?state=closed");
      } else if (code === "SESSION_NOT_OPEN") {
        router.push("/scan?state=closed");
      } else {
        setErrorMsg(apiErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleShowExpiredDemo = () => {
    setRawDigits("60271904");
    setExpiredMode(true);
    setErrorMsg(null);
  };

  const handleResetToken = () => {
    setRawDigits("");
    setExpiredMode(false);
    setErrorMsg(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <div>
      <MemberHeader
        title={expiredMode ? "Token kedaluwarsa" : "Input token"}
        backHref="/dashboard"
      />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Check-in pakai token
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Minta kode {tokenLength} digit dari admin pertemuan.
        </p>

        {/* Active Meeting Card */}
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
          <StatusBadge
            tone={activeSession?.status === "open" ? "blue" : "neutral"}
          >
            {activeSession?.status === "open" ? "Dibuka" : "Ditutup"}
          </StatusBadge>
        </Card>

        <form onSubmit={handleConfirm} noValidate className="mt-6">
          <label
            htmlFor="backup-token-input"
            className="block text-[13px] font-bold text-[#162644]"
          >
            Token cadangan
          </label>
          <input
            ref={inputRef}
            id="backup-token-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={formatTokenSpaced(rawDigits, 12)}
            onChange={handleInputChange}
            placeholder={Array.from({ length: tokenLength }, () => "0").join(" ")}
            aria-label={`Token cadangan ${tokenLength} digit`}
            className={`mt-2 h-[64px] w-full rounded-[10px] border bg-white px-4 text-center text-[24px] font-bold tracking-[0.12em] text-[#162644] placeholder:text-[#c3d2ea] focus:outline-none ${
              expiredMode
                ? "border-[#4a5d7a]"
                : "border-[#d8e2f2] focus:border-[#2052a0]"
            }`}
          />

          {errorMsg && (
            <p role="alert" className="mt-2.5 text-[12.5px] font-medium text-[#9f2d2d]">
              {errorMsg}
            </p>
          )}

          {expiredMode ? (
            <>
              <InfoBanner
                tone="neutral"
                className="mt-4"
                title="Token ini sudah kedaluwarsa"
                description="Minta token baru dari admin atau gunakan QR."
              />

              <div className="mt-6 space-y-3">
                <Button fullWidth onClick={handleResetToken}>
                  Masukkan token baru
                </Button>
                <Link href="/scan" className="block">
                  <Button variant="secondary" fullWidth>
                    Kembali ke Scan QR
                  </Button>
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mt-3 text-[12px] text-[#4a5d7a]">
                {isMockMode
                  ? `Token contoh · berlaku sampai ${closeLimit}`
                  : `Berlaku sampai ${closeLimit}`}
              </p>

              <div className="mt-6 space-y-3">
                <Button type="submit" fullWidth disabled={submitting}>
                  {submitting ? "Memverifikasi..." : "Konfirmasi check-in"}
                </Button>
                {isMockMode && (
                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={handleShowExpiredDemo}
                  >
                    Lihat kondisi token kedaluwarsa
                  </Button>
                )}
              </div>
            </>
          )}
        </form>
      </main>
    </div>
  );
}

export default function TokenCheckinPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d8e2f2] border-t-[#183a71]" />
        </div>
      }
    >
      <TokenCheckinContent />
    </Suspense>
  );
}
