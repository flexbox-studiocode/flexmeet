"use client";

import React from "react";
import Link from "next/link";
import {
  BarChart2,
  FileText,
  Plus,
  ScanLine,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  formatScheduleInline,
  formatTimeRangeWib,
  formatTimeWib,
  meetingStatusLabel,
} from "@/lib/format";
import { computeDashboardMetrics } from "@/lib/dashboard-metrics";

export default function AdminDashboardPage() {
  const { state, activeMeeting, activeSession } = useFlexMeet();

  const {
    activeMembersCount,
    invitedMembersCount,
    checkedInToday,
    totalParticipantsToday,
    lateToday,
    pendingPermissionsCount,
    monthlyRate,
    hasActiveMeeting,
  } = computeDashboardMetrics(state, activeMeeting);

  const upcomingMeetings = state.meetings
    .filter((m) => m.status === "ongoing" || m.status === "scheduled")
    .sort(
      (a, b) =>
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
    )
    .slice(0, 5);

  const sessionByMeeting = new Map(
    state.attendanceSessions.map((s) => [s.meetingId, s])
  );

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            Dashboard admin
          </h1>
          <p className="mt-1 text-[14px] text-fb-ink-secondary">
            Pantau absensi, jadwal, dan pengajuan izin tim.
          </p>
        </div>

        <Link
          href="/admin/meetings/new"
          className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[8px] bg-fb-navy px-5 text-[14px] font-bold text-white transition-colors hover:bg-fb-navy-hover self-start sm:self-auto"
        >
          <Plus className="h-[16px] w-[16px]" strokeWidth={2.2} />
          <span>Buat pertemuan</span>
        </Link>
      </div>

      {/* 4 KPI Cards — Figma 1:847 & 1:3461 */}
      <section
        aria-label="Ringkasan metrik"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Link href="/admin/members" className="block h-full group">
          <Card className="flex h-full flex-col justify-between p-5 transition-all group-hover:-translate-y-0.5 group-hover:border-fb-blue/40 group-hover:shadow-md">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] text-fb-ink-secondary">Anggota aktif</p>
              <Users className="h-[17px] w-[17px] shrink-0 text-fb-blue" strokeWidth={1.9} />
            </div>
            <p className="mt-2.5 text-[28px] font-bold leading-none text-fb-ink">
              {activeMembersCount}
            </p>
            <p className="mt-2.5 text-[12px] text-fb-ink-secondary">
              {invitedMembersCount} akun menunggu aktivasi
            </p>
          </Card>
        </Link>

        <Link href="/admin/attendance" className="block h-full group">
          <Card className="flex h-full flex-col justify-between p-5 transition-all group-hover:-translate-y-0.5 group-hover:border-fb-blue/40 group-hover:shadow-md">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] text-fb-ink-secondary">Check-in hari ini</p>
              <ScanLine className="h-[17px] w-[17px] shrink-0 text-fb-blue" strokeWidth={1.9} />
            </div>
            <p className="mt-2.5 text-[28px] font-bold leading-none text-fb-ink">
              {hasActiveMeeting
                ? `${checkedInToday} / ${totalParticipantsToday}`
                : "—"}
            </p>
            <p className="mt-2.5 text-[12px] text-fb-ink-secondary">
              {hasActiveMeeting
                ? `Termasuk ${lateToday} terlambat`
                : "Tidak ada pertemuan aktif"}
            </p>
          </Card>
        </Link>

        <Link href="/admin/permissions?status=pending" className="block h-full group">
          <Card className="flex h-full flex-col justify-between p-5 transition-all group-hover:-translate-y-0.5 group-hover:border-fb-blue/40 group-hover:shadow-md">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] text-fb-ink-secondary">Izin menunggu</p>
              <FileText className="h-[17px] w-[17px] shrink-0 text-fb-blue" strokeWidth={1.9} />
            </div>
            <p className="mt-2.5 text-[28px] font-bold leading-none text-fb-ink">
              {pendingPermissionsCount}
            </p>
            <p className="mt-2.5 text-[12px] text-fb-ink-secondary">
              Perlu ditinjau admin
            </p>
          </Card>
        </Link>

        <Link href="/admin/reports" className="block h-full group">
          <Card className="flex h-full flex-col justify-between p-5 transition-all group-hover:-translate-y-0.5 group-hover:border-fb-blue/40 group-hover:shadow-md">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] text-fb-ink-secondary">Kehadiran bulan ini</p>
              <BarChart2 className="h-[17px] w-[17px] shrink-0 text-fb-blue" strokeWidth={1.9} />
            </div>
            <p className="mt-2.5 text-[28px] font-bold leading-none text-fb-ink">
              {monthlyRate}%
            </p>
            <p className="mt-2.5 text-[12px] text-fb-ink-secondary">
              Dari pertemuan yang selesai
            </p>
          </Card>
        </Link>
      </section>

      {/* Active Session Hero Banner */}
      {activeMeeting && (
        <section
          aria-label="Sesi absensi aktif"
          className="hero-surface flex flex-col justify-between gap-4 rounded-2xl p-6 text-white shadow-sm sm:flex-row sm:items-center"
        >
          <div>
            <StatusBadge tone="blueLight" minWidth={false} className="px-3.5">
              {activeSession?.status === "open"
                ? "Absensi dibuka"
                : "Absensi ditutup"}
            </StatusBadge>
            <h2 className="mt-3 text-[23px] font-bold leading-snug text-white">
              {activeMeeting.title}
            </h2>
            <p className="mt-1.5 text-[13px] text-slate-200">
              {formatTimeRangeWib(activeMeeting.startsAt, activeMeeting.endsAt)}{" "}
              · check-in sampai pukul{" "}
              {formatTimeWib(activeMeeting.checkinClosesAt, false)}
            </p>
          </div>

          <Link
            href={`/admin/attendance?meetingId=${activeMeeting.id}`}
            className="inline-flex h-[44px] shrink-0 items-center justify-center gap-2.5 rounded-[8px] bg-white px-5 text-[14px] font-bold text-fb-navy transition-colors hover:bg-fb-blue-soft self-start sm:self-auto"
          >
            <ScanLine className="h-[16px] w-[16px]" strokeWidth={2} />
            <span className="hidden xl:inline">Buka kontrol absensi</span>
            <span className="xl:hidden">Kontrol absensi</span>
          </Link>
        </section>
      )}

      {/* Upcoming Schedule Table */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Jadwal terdekat
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="h-[41px] bg-fb-slate-soft text-[12px] font-bold text-fb-ink-secondary">
                <th className="px-6 font-bold">Pertemuan</th>
                <th className="px-4 font-bold">Jadwal</th>
                <th className="px-4 font-bold">Pengulangan</th>
                <th className="px-4 font-bold">Peserta</th>
                <th className="px-4 font-bold">Status</th>
                <th className="px-6 font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fb-border text-[13.5px]">
              {upcomingMeetings.length === 0 && (
                <tr className="h-[64px] bg-white">
                  <td
                    colSpan={6}
                    className="px-6 text-center text-[13px] text-fb-ink-secondary"
                  >
                    Belum ada jadwal pertemuan terdekat.
                  </td>
                </tr>
              )}
              {upcomingMeetings.map((meeting) => {
                const ses = sessionByMeeting.get(meeting.id);
                const label = meetingStatusLabel(meeting.status, ses?.status);
                const isOpen = label === "Dibuka";
                return (
                  <tr
                    key={meeting.id}
                    className="h-[64px] bg-white transition-colors hover:bg-slate-50"
                  >
                    <td className="px-6 font-bold text-fb-ink whitespace-nowrap">
                      {meeting.title}
                    </td>
                    <td className="px-4 text-fb-ink-secondary whitespace-nowrap">
                      {formatScheduleInline(meeting.startsAt)}
                    </td>
                    <td className="px-4 text-fb-ink whitespace-nowrap">
                      {meeting.recurrenceLabel}
                    </td>
                    <td className="px-4 text-fb-ink whitespace-nowrap">
                      {meeting.participantIds.length}
                    </td>
                    <td className="px-4 whitespace-nowrap">
                      <StatusBadge tone={isOpen ? "blue" : "neutral"}>
                        {label}
                      </StatusBadge>
                    </td>
                    <td className="px-6 whitespace-nowrap">
                      {isOpen ? (
                        <Link
                          href={`/admin/attendance?meetingId=${meeting.id}`}
                          className="font-bold text-fb-blue hover:underline"
                        >
                          Kelola →
                        </Link>
                      ) : (
                        <Link
                          href={`/admin/meetings/${meeting.id}/participants`}
                          className="font-bold text-fb-blue hover:underline"
                        >
                          Detail →
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
