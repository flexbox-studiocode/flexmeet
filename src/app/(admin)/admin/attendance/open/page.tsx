"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ScanLine, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormField } from "@/components/ui/FormControls";
import { CheckinTimeline } from "@/components/meetings/CheckinTimeline";
import { TimePicker24 } from "@/components/ui/TimePicker24";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import { jakartaTodayIso } from "@/lib/datetime";
import { formatDayLongDateNoYear, formatTimeRangeWib, pad2 } from "@/lib/format";

function isoToJakartaHHmm(iso?: string | null, fallback = "09:00"): string {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return `${pad2(wib.getUTCHours())}:${pad2(wib.getUTCMinutes())}`;
}

function OpenAttendanceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const meetingIdParam = searchParams.get("meetingId");
  const { state, openAttendanceSession, showToast } = useFlexMeet();

  const meeting = useMemo(() => {
    if (meetingIdParam) {
      return state.meetings.find((x) => x.id === meetingIdParam) || null;
    }
    return state.meetings.filter(m => m.status === "scheduled")
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  }, [meetingIdParam, state.meetings]);

  const datePrefix = meeting ? jakartaTodayIso(new Date(meeting.startsAt)) : "";
  const deadline = meeting && Date.parse(meeting.checkinClosesAt) > Date.parse(meeting.endsAt)
    ? meeting.endsAt : meeting?.checkinClosesAt;

  const [openTime, setOpenTime] = useState(() =>
    isoToJakartaHHmm(meeting?.checkinOpensAt, "08:55")
  );
  const [closeTime, setCloseTime] = useState(() =>
    isoToJakartaHHmm(deadline, "09:20")
  );
  const [lateTime, setLateTime] = useState(() =>
    isoToJakartaHHmm(meeting?.lateAfter, "09:10")
  );
  const [qrExpiryTime, setQrExpiryTime] = useState(() =>
    isoToJakartaHHmm(deadline, "09:20")
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!meeting) return;
    setOpenTime(isoToJakartaHHmm(meeting.checkinOpensAt, "08:55"));
    setCloseTime(isoToJakartaHHmm(deadline, "09:20"));
    setLateTime(isoToJakartaHHmm(meeting.lateAfter, "09:10"));
    setQrExpiryTime(isoToJakartaHHmm(deadline, "09:20"));
  }, [meeting?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!meeting) {
    return (
      <Card className="space-y-4 p-6 text-center text-[14px] text-fb-ink-secondary">
        <p>Pertemuan tidak ditemukan.</p>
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

  const session = state.attendanceSessions.find(s => s.meetingId === meeting.id);
  if (meeting.status !== "scheduled" || session?.status === "closed") {
    return <Card className="space-y-4 p-6">
      <h1 className="text-xl font-bold">{meeting.title}</h1>
      <p>Sesi ini tidak dapat dibuka lagi.</p>
      <Link href={`/admin/attendance?meetingId=${meeting.id}`} className="font-bold text-fb-blue">Lihat kontrol absensi</Link>
    </Card>;
  }

  const handleOpenSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(openTime) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(closeTime) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(lateTime) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(qrExpiryTime)
    ) {
      setError("Lengkapi seluruh waktu check-in dengan format 24 jam (HH:mm).");
      return;
    }
    if (closeTime <= openTime) {
      setError(
        "Waktu tutup harus lebih lambat dari waktu buka. Check-in lintas tengah malam belum didukung."
      );
      return;
    }
    if (closeTime > isoToJakartaHHmm(meeting.endsAt)) {
      setError("Absensi harus ditutup paling lambat saat pertemuan berakhir.");
      return;
    }
    if (lateTime < openTime || lateTime > closeTime) {
      setError("Batas terlambat harus berada di antara waktu buka dan tutup.");
      return;
    }
    if (qrExpiryTime <= openTime) {
      setError("Batas berlaku QR harus lebih lambat dari waktu buka.");
      return;
    }
    if (qrExpiryTime > closeTime) {
      setError("Batas berlaku QR tidak boleh melewati waktu tutup check-in.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await openAttendanceSession({
        meetingId: meeting.id,
        checkinOpensAt: `${datePrefix}T${openTime}:00+07:00`,
        checkinClosesAt: `${datePrefix}T${closeTime}:00+07:00`,
        lateAfter: `${datePrefix}T${lateTime}:00+07:00`,
        qrExpiresAt: `${datePrefix}T${qrExpiryTime}:00+07:00`,
      });
      showToast("Sesi absensi dibuka", `QR aktif untuk ${meeting.title}`);
      router.push(`/admin/attendance?meetingId=${meeting.id}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
          Buka absensi
        </h1>
        <p className="mt-1 text-[14px] text-fb-ink-secondary">
          {meeting.title} · {formatDayLongDateNoYear(meeting.startsAt)} ·{" "}
          {formatTimeRangeWib(meeting.startsAt, meeting.endsAt)}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_310px] lg:items-start">
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Jendela dan kode check-in
          </h2>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleOpenSession} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Buka pukul" htmlFor="open-time">
                <TimePicker24 id="open-time" value={openTime} onChange={setOpenTime} />
              </FormField>

              <FormField label="Tutup otomatis" hint="Maksimal saat rapat selesai (WIB)." htmlFor="close-time">
                <TimePicker24 id="close-time" value={closeTime} onChange={value => {
                  if (qrExpiryTime === closeTime || qrExpiryTime > value) setQrExpiryTime(value);
                  setCloseTime(value);
                }} />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Terlambat mulai" htmlFor="late-time">
                <TimePicker24 id="late-time" value={lateTime} onChange={setLateTime} />
              </FormField>

              <FormField label="QR berlaku hingga" htmlFor="qr-expiry">
                <TimePicker24 id="qr-expiry" value={qrExpiryTime} onChange={setQrExpiryTime} />
              </FormField>
            </div>

            <div className="mt-6 rounded-[10px] border border-fb-border bg-slate-50 p-4">
              <p className="text-[13px] font-bold text-fb-ink">
                Pratinjau jadwal check-in
              </p>
              <ul className="mt-2 space-y-1 text-[12.5px] text-fb-ink-secondary">
                <li>
                  Rapat:{" "}
                  <span className="font-bold tabular-nums text-fb-ink">
                    {isoToJakartaHHmm(meeting.startsAt)}–{isoToJakartaHHmm(meeting.endsAt)}
                  </span>
                </li>
                <li>
                  Check-in dibuka:{" "}
                  <span className="font-bold tabular-nums text-fb-ink">{openTime || "—"}</span>
                </li>
                <li>
                  Batas tepat waktu:{" "}
                  <span className="font-bold tabular-nums text-fb-ink">{lateTime || "—"}</span>
                </li>
                <li>
                  Check-in ditutup:{" "}
                  <span className="font-bold tabular-nums text-fb-ink">{closeTime || "—"}</span>
                </li>
                <li>
                  QR berlaku hingga:{" "}
                  <span className="font-bold tabular-nums text-fb-ink">{qrExpiryTime || "—"}</span>
                </li>
              </ul>
            </div>

            <div className="mt-4">
              <CheckinTimeline
                startTime={isoToJakartaHHmm(meeting.startsAt)}
                endTime={isoToJakartaHHmm(meeting.endsAt)}
                checkinOpenTime={openTime}
                checkinCloseTime={closeTime}
                lateAfterTime={lateTime}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <Link href="/admin/meetings">
                <Button variant="secondary" size="sm">
                  Kembali
                </Button>
              </Link>
              <Button
                type="submit"
                disabled={submitting}
                leftIcon={<ScanLine className="h-[15px] w-[15px]" />}
              >
                {submitting ? "Membuka..." : "Buka absensi"}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Daftar peserta
          </h2>
          <p className="mt-3 text-[13.5px] text-fb-ink-secondary">
            {meeting.participantIds.length} peserta diundang
          </p>
          <Link
            href={`/admin/meetings/${meeting.id}/participants`}
            className="relative mt-4 flex h-[42px] w-full items-center justify-center rounded-[8px] border border-fb-border bg-white px-4 text-[13.5px] font-bold text-fb-ink transition-colors hover:bg-slate-50"
          >
            <Users
              className="absolute left-3.5 h-[15px] w-[15px]"
              strokeWidth={1.9}
            />
            <span>Tinjau peserta</span>
          </Link>
        </Card>
      </div>
    </div>
  );
}

export default function AdminOpenAttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
        </div>
      }
    >
      <OpenAttendanceContent />
    </Suspense>
  );
}
