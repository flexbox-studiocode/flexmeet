"use client";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, Plus, Presentation, ScanLine } from "lucide-react";
import { Avatar } from "@/components/ui/Card";
import { DateTile } from "@/components/meetings/DateTile";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useSessionWindow } from "@/components/attendance/useSessionWindow";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  formatDayLongDateNoYear,
  formatTimeRangeWib,
  formatTimeWib,
  meetingStatusLabel,
} from "@/lib/format";
import { computeDashboardMetrics } from "@/lib/dashboard-metrics";

export default function AdminDashboardPage() {
  const { state, activeMeeting: meeting, activeSession: session } = useFlexMeet();
  const { open, early, qrValue } = useSessionWindow(meeting, session);
  const {
    activeMembersCount,
    invitedMembersCount,
    checkedInToday,
    totalParticipantsToday,
    lateToday,
    pendingPermissionsCount,
    monthlyRate,
  } = computeDashboardMetrics(state, meeting);
  const progress = totalParticipantsToday ? checkedInToday / totalParticipantsToday : 0;
  const pending = state.leaveRequests.filter((r) => r.status === "pending").slice(0, 4);
  const sessions = new Map(state.attendanceSessions.map((s) => [s.meetingId, s]));
  const agenda = state.meetings
    .filter(
      (m) => (m.status === "scheduled" || m.status === "ongoing") && (!open || m.id !== meeting?.id),
    )
    .sort(
      (a, b) =>
        Number(sessions.get(b.id)?.status === "open") - Number(sessions.get(a.id)?.status === "open") ||
        Date.parse(a.startsAt) - Date.parse(b.startsAt),
    )
    .slice(0, 5);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[32px] font-bold">Dashboard admin</h1>
        <Link className="action max-sm:w-full" href="/admin/meetings/new">
          <Plus size={18} />
          Buat pertemuan
        </Link>
      </div>
      {open && meeting && session ? (
        <section
          aria-label="Sesi absensi aktif"
          className="grid items-center gap-5 rounded-2xl border border-fb-border bg-white p-5 sm:p-7 lg:grid-cols-[1fr_auto]"
        >
          <div className="min-w-0">
            <StatusBadge tone={early ? "mid" : "success"}>
              {early ? "Menunggu waktu check-in" : "Absensi dibuka"}
            </StatusBadge>
            <h2 className="mt-3 text-2xl font-bold leading-tight">{meeting.title}</h2>
            <p className="mt-1.5 text-sm text-fb-ink-secondary">
              {formatDayLongDateNoYear(meeting.startsAt)} ·{" "}
              {formatTimeRangeWib(meeting.startsAt, meeting.endsAt)}
            </p>
            <div className="mt-5 flex flex-wrap gap-2 max-sm:[&>a]:flex-auto max-sm:[&>a]:px-2 max-sm:[&>a]:text-[13px]">
              <Link className="action" href={`/admin/attendance?meetingId=${meeting.id}`}>
                <ScanLine size={17} />
                Kontrol absensi
              </Link>
              {qrValue && (
                <Link className="action-alt" href={`/admin/meetings/${meeting.id}/presentation`}>
                  <Presentation size={17} />
                  Presentasi QR
                </Link>
              )}
            </div>
          </div>
          <div className="flex items-center gap-4 border-t border-fb-border pt-5 lg:border-t-0 lg:border-l lg:py-3 lg:pl-7 xl:gap-6 xl:pl-10">
            <div className="relative size-[78px] shrink-0 sm:size-28">
              <svg viewBox="0 0 100 100" className="-rotate-90" fill="none" strokeWidth="9" aria-hidden>
                <circle cx="50" cy="50" r="44" stroke="var(--fb-slate-soft)" />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  pathLength="100"
                  stroke="var(--fb-blue)"
                  strokeDasharray={`${progress * 100} 100`}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute inset-0 grid place-items-center text-lg font-bold tracking-tight sm:text-2xl">
                {Math.round(progress * 100)}%
              </span>
            </div>
            <div className="text-sm text-fb-ink-secondary">
              <p>
                <strong className="text-2xl text-fb-ink">
                  {checkedInToday} / {totalParticipantsToday}
                </strong>{" "}
                check-in
              </p>
              <p>Termasuk {lateToday} terlambat</p>
              <p className="mt-2 font-semibold text-fb-ink">
                {early ? "Buka" : "Tutup"}{" "}
                {formatTimeWib(early ? session.checkinOpensAt : session.checkinClosesAt)}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-fb-border py-5">
          <h2 className="font-bold">Tidak ada sesi aktif</h2>
          <Link className="action-alt" href="/admin/meetings">
            Kelola jadwal <ChevronRight size={16} />
          </Link>
        </div>
      )}
      <div className="grid items-start gap-8 pt-2 lg:grid-cols-[1.55fr_1fr] lg:gap-10">
        <section>
          <div className="flex items-center justify-between gap-2 pb-3">
            <h2 className="text-xl font-bold">Jadwal terdekat</h2>
            <Link
              href="/admin/meetings"
              className="py-2 text-sm font-semibold text-fb-blue hover:underline"
            >
              Semua jadwal
            </Link>
          </div>
          {!agenda.length && (
            <p className="text-sm text-fb-ink-secondary">Belum ada jadwal berikutnya.</p>
          )}
          <ul className="divide-y divide-fb-border border-y border-fb-border">
            {agenda.map((m) => {
              const label = meetingStatusLabel(m.status, sessions.get(m.id)?.status);
              return (
                <li key={m.id}>
                  <Link
                    href={
                      label === "Dibuka"
                        ? `/admin/attendance?meetingId=${m.id}`
                        : `/admin/meetings/${m.id}/participants`
                    }
                    className="group flex items-center gap-4 py-5"
                  >
                    <DateTile date={m.startsAt} />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold group-hover:text-fb-blue">{m.title}</h3>
                      <p className="mt-1 text-[13px] text-fb-ink-secondary">
                        {formatTimeRangeWib(m.startsAt, m.endsAt)} · {m.participantIds.length} peserta ·{" "}
                        {m.recurrenceLabel}
                      </p>
                      {label !== "Terjadwal" && (
                        <p className="text-sm font-semibold text-fb-blue">{label}</p>
                      )}
                    </div>
                    <ChevronRight size={18} className="shrink-0 text-fb-ink-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="space-y-6">
          <div>
            <h2>
              <Link
                className="flex items-center gap-2 pb-4 text-xl font-bold hover:text-fb-blue"
                href="/admin/permissions?status=pending"
              >
                Izin menunggu <span className="text-fb-blue">{pendingPermissionsCount}</span>
                <ArrowUpRight size={18} className="ml-auto" />
              </Link>
            </h2>
            {!pending.length && (
              <p className="text-sm text-fb-ink-secondary">Semua pengajuan sudah ditinjau.</p>
            )}
            <ul className="divide-y divide-fb-border border-y border-fb-border">
              {pending.map((r) => {
                const user = state.users.find((u) => u.id === r.userId);
                return (
                  <li key={r.id}>
                    <Link
                      href={`/admin/permissions/${r.id}`}
                      className="flex items-center gap-3 py-3.5 hover:text-fb-blue"
                    >
                      <Avatar initials={user?.initials ?? "–"} size="sm" />
                      <span className="min-w-0 flex-1 text-sm font-bold">
                        {user?.name ?? "Anggota FlexBox"}
                        <span className="block truncate text-[13px] font-normal text-fb-ink-secondary">
                          {r.reason}
                        </span>
                      </span>
                      <ChevronRight size={16} className="text-fb-ink-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="divide-y divide-fb-border text-sm">
            <Link
              href="/admin/members"
              className="flex items-center justify-between gap-2 py-3 hover:text-fb-blue"
            >
              <span>
                Anggota aktif
                <span className="block text-xs text-fb-ink-secondary">
                  {invitedMembersCount} menunggu aktivasi
                </span>
              </span>
              <strong className="text-xl">{activeMembersCount}</strong>
            </Link>
            <Link
              href="/admin/reports"
              className="flex items-center justify-between gap-2 py-3 hover:text-fb-blue"
            >
              Kehadiran bulan ini<strong className="text-xl">{monthlyRate}%</strong>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
