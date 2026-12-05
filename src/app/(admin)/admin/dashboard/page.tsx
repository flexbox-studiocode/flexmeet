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

export default function AdminDashboardPage() {
  const { state, activeMeeting, activeSession } = useFlexMeet();

  const membersOnly = state.users.filter((u) => u.role === "member");
  const activeMembersCount = membersOnly.filter(
    (u) => u.accountStatus === "active"
  ).length;
  const invitedMembersCount = membersOnly.filter(
    (u) => u.accountStatus === "invited"
  ).length;

  const activeRecords = activeMeeting
    ? state.attendanceRecords.filter((r) => r.meetingId === activeMeeting.id)
    : [];
  const checkedInToday = activeRecords.filter(
    (r) => r.status === "present" || r.status === "late"
  ).length;
  const lateToday = activeRecords.filter((r) => r.status === "late").length;
  const totalParticipantsToday = activeMeeting?.participantIds.length ?? 24;

  const pendingPermissionsCount = state.leaveRequests.filter(
    (lr) => lr.status === "pending"
  ).length;

  const completedMeetingIds = new Set(
    state.meetings
      .filter((m) => m.status === "completed")
      .map((m) => m.id)
  );
  const completedRecords = state.attendanceRecords.filter((r) =>
    completedMeetingIds.has(r.meetingId)
  );
  const attendedCompleted = completedRecords.filter(
    (r) => r.status === "present" || r.status === "late"
  ).length;
  const monthlyRate =
    completedRecords.length > 0
      ? Math.round((attendedCompleted / completedRecords.length) * 100)
      : 83;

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
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Dashboard admin
          </h1>
          <p className="mt-1 text-[14px] text-[#4a5d7a]">
            Pantau absensi, jadwal, dan pengajuan izin tim.
          </p>
        </div>

        <Link
          href="/admin/meetings/new"
          className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[8px] bg-[#183a71] px-5 text-[14px] font-bold text-white transition-colors hover:bg-[#122d59] self-start sm:self-auto"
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
          <Card className="flex h-full flex-col justify-between p-5 transition-colors group-hover:border-[#2052a0]/40">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] text-[#4a5d7a]">Anggota aktif</p>
              <Users className="h-[17px] w-[17px] shrink-0 text-[#2052a0]" strokeWidth={1.9} />
            </div>
            <p className="mt-2.5 text-[28px] font-bold leading-none text-[#162644]">
              {activeMembersCount}
            </p>
            <p className="mt-2.5 text-[12px] text-[#4a5d7a]">
              {invitedMembersCount} akun menunggu aktivasi
            </p>
          </Card>
        </Link>

        <Link href="/admin/attendance" className="block h-full group">
          <Card className="flex h-full flex-col justify-between p-5 transition-colors group-hover:border-[#2052a0]/40">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] text-[#4a5d7a]">Check-in hari ini</p>
              <ScanLine className="h-[17px] w-[17px] shrink-0 text-[#2052a0]" strokeWidth={1.9} />
            </div>
            <p className="mt-2.5 text-[28px] font-bold leading-none text-[#162644]">
              {checkedInToday} / {totalParticipantsToday}
            </p>
            <p className="mt-2.5 text-[12px] text-[#4a5d7a]">
              Termasuk {lateToday} terlambat
            </p>
          </Card>
        </Link>

        <Link href="/admin/permissions" className="block h-full group">
          <Card className="flex h-full flex-col justify-between p-5 transition-colors group-hover:border-[#2052a0]/40">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] text-[#4a5d7a]">Izin menunggu</p>
              <FileText className="h-[17px] w-[17px] shrink-0 text-[#2052a0]" strokeWidth={1.9} />
            </div>
            <p className="mt-2.5 text-[28px] font-bold leading-none text-[#162644]">
              {pendingPermissionsCount}
            </p>
            <p className="mt-2.5 text-[12px] text-[#4a5d7a]">
              Perlu ditinjau admin
            </p>
          </Card>
        </Link>

        <Link href="/admin/reports" className="block h-full group">
          <Card className="flex h-full flex-col justify-between p-5 transition-colors group-hover:border-[#2052a0]/40">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] text-[#4a5d7a]">Kehadiran bulan ini</p>
              <BarChart2 className="h-[17px] w-[17px] shrink-0 text-[#2052a0]" strokeWidth={1.9} />
            </div>
            <p className="mt-2.5 text-[28px] font-bold leading-none text-[#162644]">
              {monthlyRate}%
            </p>
            <p className="mt-2.5 text-[12px] text-[#4a5d7a]">
              Dari pertemuan yang selesai
            </p>
          </Card>
        </Link>
      </section>

      {/* Active Session Hero Banner */}
      {activeMeeting && (
        <section
          aria-label="Sesi absensi aktif"
          className="flex flex-col justify-between gap-4 rounded-[12px] bg-[#183a71] p-6 text-white sm:flex-row sm:items-center"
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
            <p className="mt-1.5 text-[13px] text-[#deebff]">
              {formatTimeRangeWib(activeMeeting.startsAt, activeMeeting.endsAt)}{" "}
              · check-in sampai pukul{" "}
              {formatTimeWib(activeMeeting.checkinClosesAt, false)}
            </p>
          </div>

          <Link
            href={`/admin/attendance?meetingId=${activeMeeting.id}`}
            className="inline-flex h-[44px] shrink-0 items-center justify-center gap-2.5 rounded-[8px] bg-[#bedaff] px-5 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#a9ceff] self-start sm:self-auto"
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
          <h2 className="text-[18px] font-bold text-[#162644]">
            Jadwal terdekat
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="h-[41px] bg-[#e8eff9] text-[12px] font-bold text-[#4a5d7a]">
                <th className="px-6 font-bold">Pertemuan</th>
                <th className="px-4 font-bold">Jadwal</th>
                <th className="px-4 font-bold">Pengulangan</th>
                <th className="px-4 font-bold">Peserta</th>
                <th className="px-4 font-bold">Status</th>
                <th className="px-6 font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d8e2f2] text-[13.5px]">
              {upcomingMeetings.map((meeting) => {
                const ses = sessionByMeeting.get(meeting.id);
                const label = meetingStatusLabel(meeting.status, ses?.status);
                const isOpen = label === "Dibuka";
                return (
                  <tr
                    key={meeting.id}
                    className="h-[64px] bg-white transition-colors hover:bg-[#f8fbff]"
                  >
                    <td className="px-6 font-bold text-[#162644] whitespace-nowrap">
                      {meeting.title}
                    </td>
                    <td className="px-4 text-[#4a5d7a] whitespace-nowrap">
                      {formatScheduleInline(meeting.startsAt)}
                    </td>
                    <td className="px-4 text-[#162644] whitespace-nowrap">
                      {meeting.recurrenceLabel}
                    </td>
                    <td className="px-4 text-[#162644] whitespace-nowrap">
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
                          className="font-bold text-[#2052a0] hover:underline"
                        >
                          Kelola →
                        </Link>
                      ) : (
                        <Link
                          href={`/admin/meetings/${meeting.id}/participants`}
                          className="font-bold text-[#2052a0] hover:underline"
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
