"use client";

import React, { useEffect, useState } from "react";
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
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { LeaveDecisionWatcher } from "@/components/permissions/LeaveDecisionWatcher";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  attendanceStatusLabel,
  checkinMethodLabel,
  formatScheduleInline,
  formatTimeRangeWib,
  formatTimeWib,
  getFirstName,
} from "@/lib/format";

export default function MemberDashboardPage() {
  const { state, currentUser, activeMeeting, activeSession, memberStreak } =
    useFlexMeet();
  const [today, setToday] = useState("");

  useEffect(() => {
    setToday(
      new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date())
    );
  }, []);

  const member = currentUser?.role === "member" ? currentUser : null;
  if (!member) return null;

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
      )[0] || null;

  const heroBadgeLabel = alreadyCheckedIn
    ? "Sudah check-in"
    : isSessionOpen
      ? "Absensi dibuka"
      : "Absensi ditutup";

  return (
    <div>
      <LeaveDecisionWatcher />
      <MemberHeader mode="brand" />

      <main className="px-5 pt-5">
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
          <div className="lg:col-span-8">
            <p className="text-[12px] text-[#4a5d7a]">{today}</p>
            <h1 className="mt-1 text-[34px] font-bold leading-tight tracking-[-0.02em] text-[#162644] lg:text-[32px]">
              Halo, {getFirstName(member.name)}!
            </h1>

            {/* Active Meeting Hero Card */}
            {activeMeeting ? (
              <section
                aria-label="Pertemuan aktif"
                className="mt-5 rounded-[12px] bg-[#183a71] p-[18px] text-white lg:p-7"
              >
                <StatusBadge tone="blueLight" minWidth={false} className="px-3.5">
                  {heroBadgeLabel}
                </StatusBadge>

                <h2 className="mt-3.5 text-[23px] font-bold leading-snug text-white lg:text-[27px]">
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

                <div className="mt-5 grid grid-cols-2 gap-2.5 lg:max-w-[420px]">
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
            ) : (
              <Card className="mt-5 p-6">
                <p className="text-[14px] font-bold text-[#162644]">
                  Belum ada sesi absensi aktif
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[#4a5d7a]">
                  Sesi akan muncul di sini setelah admin membuka absensi
                  pertemuan.
                </p>
              </Card>
            )}

            {/* Metric Summary Cards */}
            <section
              aria-label="Ringkasan kehadiran"
              className="mt-4 grid grid-cols-2 gap-3"
            >
              <Link href="/streak" className="block group">
                <Card className="flex h-[110px] flex-col justify-between p-4 transition-colors group-hover:border-[#2052a0]/40 lg:h-[124px] lg:p-5">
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
                <Card className="flex h-[110px] flex-col justify-between p-4 transition-colors group-hover:border-[#2052a0]/40 lg:h-[124px] lg:p-5">
                  <div className="flex items-start justify-between">
                    <span className="text-[34px] font-bold leading-none tracking-[-0.02em] text-[#162644]">
                      {attendancePct}%
                    </span>
                    <BarChart2
                      className="mt-1 h-[16px] w-[16px] text-[#2052a0]"
                      strokeWidth={2}
                    />
                  </div>
                  <p className="text-[13px] text-[#4a5d7a]">
                    Kehadiran bulan ini
                  </p>
                </Card>
              </Link>
            </section>

            {/* Desktop attendance snapshot */}
            <Card className="mt-5 hidden overflow-hidden lg:block">
              <div className="flex items-center justify-between px-6 py-4">
                <h2 className="text-[17px] font-bold text-[#162644]">
                  Kehadiran terakhir
                </h2>
                <Link
                  href="/attendance"
                  className="text-[13px] font-bold text-[#2052a0] hover:underline"
                >
                  Lihat rekap →
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left">
                  <thead>
                    <tr className="h-[40px] bg-[#e8eff9] text-[12px] font-bold text-[#4a5d7a]">
                      <th className="px-6 font-bold">Pertemuan</th>
                      <th className="px-4 font-bold">Jadwal</th>
                      <th className="px-4 font-bold">Metode</th>
                      <th className="px-6 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#d8e2f2] text-[13px]">
                    {userRecords
                      .slice()
                      .sort(
                        (a, b) =>
                          new Date(b.checkedInAt ?? b.updatedAt).getTime() -
                          new Date(a.checkedInAt ?? a.updatedAt).getTime()
                      )
                      .slice(0, 4)
                      .map((record) => {
                        const meeting = state.meetings.find(
                          (m) => m.id === record.meetingId
                        );
                        return (
                          <tr key={record.id} className="h-[52px] bg-white">
                            <td className="px-6 font-bold text-[#162644]">
                              {meeting?.title ?? "Pertemuan"}
                            </td>
                            <td className="px-4 text-[#4a5d7a]">
                              {meeting ? formatScheduleInline(meeting.startsAt) : "—"}
                            </td>
                            <td className="px-4 text-[#4a5d7a]">
                              {checkinMethodLabel(record.checkinMethod)}
                            </td>
                            <td className="px-6 text-[#162644]">
                              <StatusBadge tone={attendanceBadgeTone(record.status)}>
                                {attendanceStatusLabel(record.status, "member")}
                              </StatusBadge>
                            </td>
                          </tr>
                        );
                      })}
                    {userRecords.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-6 py-8 text-center text-[#4a5d7a]"
                        >
                          Belum ada riwayat kehadiran.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-4">
            {/* Next Meeting */}
            <section aria-label="Pertemuan berikutnya" className="mt-6 lg:mt-0">
              <h2 className="text-[19px] font-bold text-[#162644]">
                Pertemuan berikutnya
              </h2>

              {nextMeeting ? (
                <Card className="mt-3 flex items-center justify-between gap-3 px-3.5 py-3.5 lg:px-4 lg:py-4">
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
            <div className="mt-5 lg:mt-5">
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
          </div>
        </div>
      </main>
    </div>
  );
}