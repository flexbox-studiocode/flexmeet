"use client";

import { Suspense, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { DateTile } from "@/components/meetings/DateTile";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { MemberHeader } from "@/components/layout/MemberShell";

import { InfoBanner } from "@/components/ui/InfoBanner";
import { formatScheduleInline, formatTimeWib } from "@/lib/format";
import { useSessionWindow } from "./useSessionWindow";

interface CheckinPanelProps {
  title: string;
  children: (meetingId: string) => ReactNode;
}

function Panel({ title, children }: CheckinPanelProps) {
  const { state, currentUser, activeSession } = useFlexMeet();
  const params = useSearchParams();
  const [selection, setSelection] = useState(params.get("meetingId") ?? activeSession?.meetingId);
  const meetingId = selection ?? activeSession?.meetingId;
  const session = state.attendanceSessions.find((item) => item.meetingId === meetingId);
  const meeting = state.meetings.find((item) => item.id === meetingId);
  const open = new Set(
    state.attendanceSessions.filter((item) => item.status === "open").map((item) => item.meetingId),
  );
  const choices = state.meetings.filter(
    (item) => open.has(item.id) && currentUser && item.participantIds.includes(currentUser.id),
  );
  const attended = state.attendanceRecords.find(
    (record) =>
      record.userId === currentUser?.id &&
      record.meetingId === meetingId &&
      (record.status === "present" || record.status === "late"),
  );
  const restricted = currentUser && meeting && !meeting.participantIds.includes(currentUser.id);
  const windowState = useSessionWindow(meeting, session);
  const available = meeting && session && windowState.open;
  const early = windowState.early && session && !attended;

  return (
    <>
      <MemberHeader title={title} backHref="/dashboard" />
      <main className="px-4 pt-4">
        <div className="mx-auto max-w-md space-y-4">
          {(choices.length > 1 || (choices.length > 0 && (!available || restricted))) && (
            <label className="block text-sm font-semibold">
              Pilih pertemuan
              <select
                value={available && !restricted ? meetingId : ""}
                onChange={(event) => setSelection(event.target.value)}
                className="mt-2 block h-12 w-full rounded-xl border border-fb-border bg-white px-3"
              >
                {(!available || restricted) && (
                  <option value="" disabled>
                    Pilih sesi terbuka
                  </option>
                )}
                {choices.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {formatScheduleInline(item.startsAt)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {meeting && (
            <div className="flex items-center gap-3 border-b border-fb-border pb-4">
              <DateTile date={meeting.startsAt} />
              <div className="min-w-0">
                <p className="break-words text-sm font-bold">{meeting.title}</p>
                <p className="mt-1 text-xs text-fb-ink-secondary">
                  {formatTimeWib(meeting.startsAt)}
                  {available && ` · Tutup ${formatTimeWib(session.checkinClosesAt)}`}
                </p>
              </div>
            </div>
          )}
          {restricted || attended || !available || early ? (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold">
                {restricted
                  ? "Akses check-in terbatas"
                  : attended
                    ? "Sudah check-in"
                    : early
                      ? "Belum waktunya check-in"
                      : "Absensi ditutup"}
              </h1>
              <InfoBanner
                title={attended ? "Kehadiran terkonfirmasi" : "Check-in belum diproses"}
                description={
                  restricted
                    ? "Akunmu belum terdaftar sebagai peserta. Hubungi admin jika ada kesalahan."
                    : attended
                      ? attended.checkedInAt
                        ? `Kehadiran sudah tercatat pukul ${formatTimeWib(attended.checkedInAt)}.`
                        : "Kehadiranmu sudah tercatat."
                      : early && session
                        ? `Check-in dibuka ${formatScheduleInline(session.checkinOpensAt)}.`
                        : "Sesi absensi tidak tersedia. Periksa jadwal atau hubungi admin."
                }
              />
              <Link
                href={attended ? "/attendance" : "/dashboard"}
                className="flex min-h-12 items-center justify-center rounded-xl bg-fb-blue px-4 text-sm font-bold text-white"
              >
                {attended ? "Lihat rekap absensi" : "Kembali ke beranda"}
              </Link>
            </div>
          ) : (
            <div key={meeting.id}>{children(meeting.id)}</div>
          )}
        </div>
      </main>
    </>
  );
}

export function CheckinPanel(props: CheckinPanelProps) {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-5">
          Memuat sesi…
        </p>
      }
    >
      <Panel {...props} />
    </Suspense>
  );
}
