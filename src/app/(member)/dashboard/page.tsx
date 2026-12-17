"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, KeyRound, ScanLine } from "lucide-react";
import { DateTile } from "@/components/meetings/DateTile";
import { useSessionWindow } from "@/components/attendance/useSessionWindow";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Card } from "@/components/ui/Card";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { LeaveDecisionWatcher } from "@/components/permissions/LeaveDecisionWatcher";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { attendanceRate, countStatus, isQualifyingMeeting, wibDate } from "@/lib/attendance-report";
import {
  attendanceStatusLabel,
  checkinMethodLabel,
  formatDayLongDateNoYear,
  formatTimeRangeWib,
  formatTimeWib,
  getFirstName,
} from "@/lib/format";

export default function MemberDashboardPage() {
  const { state, currentUser, activeMeeting, activeSession, memberStreak } = useFlexMeet();
  const [today, setToday] = useState("");

  useEffect(() => {
    setToday(
      new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date()),
    );
  }, []);

  const { open, early } = useSessionWindow(activeMeeting, activeSession);
  const member = currentUser?.role === "member" ? currentUser : null;
  if (!member) return null;

  const now = state.serverNow ? new Date(state.serverNow) : new Date();
  const currentMonth = wibDate(now.toISOString()).slice(0, 7);
  const meetingById = new Map(state.meetings.map((m) => [m.id, m]));
  const userRecords = state.attendanceRecords.filter((r) => r.userId === member.id);
  const recordByMeeting = new Map(userRecords.map((r) => [r.meetingId, r]));

  // Canonical current-month attendance rate (matches admin/report policy):
  // qualifying completed required meetings in current WIB month, excluding
  // approved leave (`excused`) and `pending_review` from the denominator.
  const monthlyCounts = { present: 0, late: 0, excused: 0, absent: 0, pendingReview: 0 };
  for (const meeting of state.meetings) {
    if (
      !meeting.participantIds.includes(member.id) ||
      !isQualifyingMeeting(meeting, now) ||
      !wibDate(meeting.startsAt).startsWith(currentMonth)
    ) {
      continue;
    }
    const rec = recordByMeeting.get(meeting.id);
    if (rec) countStatus(monthlyCounts, rec.status);
  }
  const attendancePct = Math.round(attendanceRate(monthlyCounts));

  const recentAttendanceRows = userRecords
    .map((record) => ({ record, meeting: meetingById.get(record.meetingId) }))
    .filter(
      (
        item,
      ): item is { record: (typeof userRecords)[number]; meeting: NonNullable<typeof item.meeting> } =>
        Boolean(
          item.meeting && (item.meeting.status === "completed" || item.meeting.status === "ongoing"),
        ),
    )
    .sort((a, b) => Date.parse(b.meeting.startsAt) - Date.parse(a.meeting.startsAt))
    .slice(0, 4);

  const checked = activeMeeting && recordByMeeting.get(activeMeeting.id);
  const attended = checked && (checked.status === "present" || checked.status === "late");
  const nextMeeting =
    state.meetings
      .filter(
        (m) =>
          m.status === "scheduled" &&
          (!open || m.id !== activeMeeting?.id) &&
          m.participantIds.includes(member.id),
      )
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0] || null;

  return (
    <>
      <LeaveDecisionWatcher />
      <MemberHeader mode="brand" />
      <main className="px-4 pt-5">
        <p className="text-sm text-fb-ink-secondary">{today}</p>
        <h1 className="mt-1 mb-6 text-[32px] font-bold">Halo, {getFirstName(member.name)}!</h1>
        <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          {open && activeMeeting && activeSession ? (
            <section
              aria-label="Pertemuan aktif"
              className="min-w-0 rounded-2xl border border-fb-border bg-white p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge tone={early ? "mid" : "success"}>
                  {attended ? "Sudah check-in" : early ? "Belum waktunya check-in" : "Absensi dibuka"}
                </StatusBadge>
                <p className="text-[13px] font-medium text-fb-ink-secondary">
                  {attended && checked.checkedInAt
                    ? formatTimeWib(checked.checkedInAt)
                    : early
                      ? `Buka ${formatTimeWib(activeSession.checkinOpensAt)}`
                      : `Tutup ${formatTimeWib(activeSession.checkinClosesAt)}`}
                </p>
              </div>
              <h2 className="mt-4 text-[23px] font-bold leading-tight">{activeMeeting.title}</h2>
              <p className="mt-1 text-sm text-fb-ink-secondary">
                {formatDayLongDateNoYear(activeMeeting.startsAt)} ·{" "}
                {formatTimeRangeWib(activeMeeting.startsAt, activeMeeting.endsAt)}
              </p>
              {activeMeeting.location && (
                <p className="mt-1 text-sm text-fb-ink-secondary">{activeMeeting.location}</p>
              )}
              {attended ? (
                <Link className="action-alt mt-5 w-full" href="/attendance">
                  Lihat rekap absensi
                </Link>
              ) : (
                !early && (
                  <div className="mt-6 flex flex-wrap gap-2">
                    <Link
                      className="action flex-[1_0_auto]"
                      href={`/scan?meetingId=${activeMeeting.id}`}
                    >
                      <ScanLine size={19} />
                      Scan QR
                    </Link>
                    <Link
                      className="action-alt flex-[1_0_auto]"
                      href={`/token?meetingId=${activeMeeting.id}`}
                    >
                      <KeyRound size={17} />
                      Input token
                    </Link>
                  </div>
                )
              )}
            </section>
          ) : (
            <Card className="p-6">
              <h2 className="text-xl font-bold">Belum ada sesi absensi aktif</h2>
              <p className="mt-2 text-sm text-fb-ink-secondary">
                Saat admin membuka sesi, kamu bisa check-in di sini.
              </p>
            </Card>
          )}
          <section
            aria-label="Ringkasan kehadiran"
            className="grid grid-cols-2 divide-x divide-fb-border self-center xl:block xl:divide-x-0 xl:divide-y"
          >
            {[
              ["/attendance", "Kehadiran bulan ini", `${attendancePct}%`],
              ["/streak", "Streak saat ini", memberStreak?.currentStreak ?? 0],
            ].map(([href, label, value]) => (
              <Link
                key={href}
                href={String(href)}
                className="group flex flex-col gap-1 px-3 first:pl-0 xl:flex-row xl:items-center xl:justify-between xl:px-0 xl:py-5"
              >
                <span className="text-[26px] font-bold tracking-tight xl:order-last">{value}</span>
                <span className="flex items-center gap-1 text-[13px] font-medium text-fb-ink-secondary group-hover:text-fb-blue xl:text-base">
                  {label}
                  <ChevronRight size={14} className="shrink-0" />
                </span>
              </Link>
            ))}
          </section>
        </div>
        <section className="mt-7 border-y border-fb-border py-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Pertemuan berikutnya</h2>
            <Link
              className="py-2 text-sm font-bold text-fb-blue hover:underline"
              href="/permissions/new"
            >
              Ajukan izin
            </Link>
          </div>
          {nextMeeting ? (
            <div className="mt-3 flex items-center gap-3">
              <DateTile date={nextMeeting.startsAt} />
              <div>
                <h3 className="font-bold">{nextMeeting.title}</h3>
                <p className="text-sm text-fb-ink-secondary">
                  {formatTimeRangeWib(nextMeeting.startsAt, nextMeeting.endsAt)}
                  {nextMeeting.location && ` · ${nextMeeting.location}`}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-fb-ink-secondary">Belum ada jadwal berikutnya.</p>
          )}
        </section>
        <section className="mt-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Kehadiran terakhir</h2>
            <Link href="/attendance" className="py-2 text-sm font-semibold text-fb-blue hover:underline">
              Lihat rekap
            </Link>
          </div>
          <table className="mt-2 w-full text-left text-sm">
            <thead className="sr-only">
              <tr>
                <th>Pertemuan</th>
                <th>Metode</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fb-border">
              {recentAttendanceRows.map(({ meeting, record }) => (
                <tr key={record.id}>
                  <td className="py-3 pr-2 font-semibold">
                    {meeting.title}
                    <span className="block text-xs font-normal text-fb-ink-secondary">
                      {formatDayLongDateNoYear(meeting.startsAt)} · {formatTimeWib(meeting.startsAt)}
                    </span>
                  </td>
                  <td className="hidden text-fb-ink-secondary sm:table-cell">
                    {checkinMethodLabel(record.checkinMethod)}
                  </td>
                  <td className="text-right">
                    <StatusBadge tone={attendanceBadgeTone(record.status)}>
                      {attendanceStatusLabel(record.status, "member")}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
              {!recentAttendanceRows.length && (
                <tr>
                  <td colSpan={3}>Belum ada riwayat kehadiran.</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </main>
    </>
  );
}
