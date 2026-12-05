"use client";

import React from "react";
import Link from "next/link";
import {
  BarChart2,
  Calendar,
  Clock,
  FileText,
  KeyRound,
  MapPin,
  ScanLine,
  TrendingUp,
} from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  formatScheduleInline,
  formatTimeRangeWib,
  formatTimeWib,
  getFirstName,
} from "@/lib/format";

export default function MemberDashboardPage() {
  const { state, currentUser, activeMeeting, activeSession, memberStreak } =
    useFlexMeet();

  const member =
    currentUser?.role === "member"
      ? currentUser
      : state.users.find((u) => u.id === "usr-nara") || state.users[1];

  const userRecords = state.attendanceRecords.filter(
    (r) => r.userId === member.id
  );
  const attendedCount = userRecords.filter(
    (r) => r.status === "present" || r.status === "late"
  ).length;
  const attendancePct =
    userRecords.length > 0
      ? Math.round((attendedCount / userRecords.length) * 100)
      : 0;

  const isSessionOpen = activeSession?.status === "open";
  const alreadyCheckedIn = activeMeeting
    ? userRecords.some(
        (r) =>
          r.meetingId === activeMeeting.id &&
          (r.status === "present" || r.status === "late")
      )
    : false;

  const nextMeeting =
    state.meetings
      .filter(
        (m) =>
          m.status === "scheduled" &&
          m.id !== activeMeeting?.id &&
          m.participantIds.includes(member.id)
      )
      .sort(
        (a, b) =>
          new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
      )[0] || state.meetings.find((m) => m.id === "mtg-dec12");

  const heroBadgeLabel = alreadyCheckedIn
    ? "Sudah check-in"
    : isSessionOpen
      ? "Absensi dibuka"
      : "Absensi ditutup";

  return (
    <div>
      <MemberHeader mode="brand" />

      <main className="px-5 pt-5">
        <p className="text-[12px] text-[#4a5d7a]">Sabtu, 5 Desember 2026</p>
        <h1 className="mt-1 text-[34px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Halo, {getFirstName(member.name)}!
        </h1>

        {/* Active Meeting Hero Card — Figma 1:2 */}
        {activeMeeting && (
          <section
            aria-label="Pertemuan aktif"
            className="mt-5 rounded-[12px] bg-[#183a71] p-[18px] text-white"
          >
            <StatusBadge tone="blueLight" minWidth={false} className="px-3.5">
              {heroBadgeLabel}
            </StatusBadge>

            <h2 className="mt-3.5 text-[23px] font-bold leading-snug text-white">
              {activeMeeting.title}
            </h2>

            <div className="mt-3 space-y-2 text-[13px] text-[#deebff]">
              <p className="flex items-center gap-2.5">
                <Clock
                  className="h-[15px] w-[15px] shrink-0 text-[#bedaff]"
                  strokeWidth={1.8}
                />
                <span>
                  {formatTimeRangeWib(
                    activeMeeting.startsAt,
                    activeMeeting.endsAt
                  )}{" "}
                  · tutup pukul{" "}
                  {formatTimeWib(activeMeeting.checkinClosesAt, false)}
                </span>
              </p>
              <p className="flex items-center gap-2.5">
                <MapPin
                  className="h-[15px] w-[15px] shrink-0 text-[#bedaff]"
                  strokeWidth={1.8}
                />
                <span>{activeMeeting.location}</span>
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <Link
                href="/scan"
                className="inline-flex h-[45px] items-center justify-center gap-2 rounded-[8px] bg-[#bedaff] px-3 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#a9ceff]"
              >
                <ScanLine className="h-[15px] w-[15px]" strokeWidth={2} />
                <span>Scan QR</span>
              </Link>
              <Link
                href="/token"
                className="inline-flex h-[45px] items-center justify-center gap-2 rounded-[8px] bg-white px-3 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#f3f6fc]"
              >
                <KeyRound className="h-[15px] w-[15px]" strokeWidth={2} />
                <span>Input token</span>
              </Link>
            </div>
          </section>
        )}

        {/* Metric Summary Cards */}
        <section
          aria-label="Ringkasan kehadiran"
          className="mt-4 grid grid-cols-2 gap-3"
        >
          <Link href="/streak" className="block group">
            <Card className="flex h-[110px] flex-col justify-between p-4 transition-colors group-hover:border-[#2052a0]/40">
              <div className="flex items-start justify-between">
                <span className="text-[34px] font-bold leading-none tracking-[-0.02em] text-[#162644]">
                  {memberStreak?.currentStreak ?? 0}
                </span>
                <TrendingUp
                  className="mt-1 h-[16px] w-[16px] text-[#2052a0]"
                  strokeWidth={2}
                />
              </div>
              <p className="text-[13px] text-[#4a5d7a]">Streak saat ini</p>
            </Card>
          </Link>

          <Link href="/attendance" className="block group">
            <Card className="flex h-[110px] flex-col justify-between p-4 transition-colors group-hover:border-[#2052a0]/40">
              <div className="flex items-start justify-between">
                <span className="text-[34px] font-bold leading-none tracking-[-0.02em] text-[#162644]">
                  {attendancePct}%
                </span>
                <BarChart2
                  className="mt-1 h-[16px] w-[16px] text-[#2052a0]"
                  strokeWidth={2}
                />
              </div>
              <p className="text-[13px] text-[#4a5d7a]">Kehadiran bulan ini</p>
            </Card>
          </Link>
        </section>

        {/* Next Meeting */}
        <section aria-label="Pertemuan berikutnya" className="mt-6">
          <h2 className="text-[19px] font-bold text-[#162644]">
            Pertemuan berikutnya
          </h2>

          {nextMeeting ? (
            <Card className="mt-3 flex items-center justify-between gap-3 px-3.5 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
                  <Calendar className="h-[16px] w-[16px]" strokeWidth={1.9} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-[#162644]">
                    {nextMeeting.title}
                  </p>
                  <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                    {formatScheduleInline(nextMeeting.startsAt)}
                  </p>
                </div>
              </div>
              <StatusBadge tone="neutral">Terjadwal</StatusBadge>
            </Card>
          ) : (
            <Card className="mt-3 p-4 text-[13px] text-[#4a5d7a]">
              Belum ada pertemuan terjadwal berikutnya.
            </Card>
          )}
        </section>

        {/* Quick Permission CTA */}
        <div className="mt-5">
          <Link
            href="/permissions/new"
            className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
          >
            <FileText
              className="absolute left-4 h-[15px] w-[15px] text-[#162644]"
              strokeWidth={1.9}
            />
            <span>Ajukan izin</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
