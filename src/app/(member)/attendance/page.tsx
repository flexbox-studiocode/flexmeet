"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { DateTile } from "@/components/meetings/DateTile";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Card } from "@/components/ui/Card";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { rangeStart } from "@/lib/reports";
import { wibDate } from "@/lib/attendance-report";
import {
  attendanceStatusLabel,
  checkinMethodLabel,
  formatShortDateYear,
  formatTimeWib,
} from "@/lib/format";

const periods = {
  all: "Semua pertemuan",
  "4weeks": "4 minggu terakhir",
  "8weeks": "8 minggu terakhir",
  attended: "Hanya yang dihadiri",
};
type Period = keyof typeof periods;

export default function MemberAttendancePage() {
  const { state, currentUser } = useFlexMeet();
  const [period, setPeriod] = useState<Period>("all");
  const member = currentUser?.role === "member" ? currentUser : null;

  const rows = useMemo(() => {
    if (!member) return [];
    const now = state.serverNow ? new Date(state.serverNow) : new Date();
    const start = rangeStart(period === "attended" ? "all" : period, now);
    const records = new Map(
      state.attendanceRecords
        .filter((record) => record.userId === member.id)
        .map((record) => [record.meetingId, record]),
    );
    return state.meetings
      .filter((meeting) => meeting.participantIds.includes(member.id))
      .filter(
        (meeting) =>
          meeting.status === "completed" || (meeting.status === "ongoing" && records.has(meeting.id)),
      )
      .filter((meeting) => !start || wibDate(meeting.startsAt) >= start)
      .map((meeting) => ({ meeting, record: records.get(meeting.id) }))
      .filter(
        ({ record }) =>
          period !== "attended" || record?.status === "present" || record?.status === "late",
      )
      .sort((a, b) => Date.parse(b.meeting.startsAt) - Date.parse(a.meeting.startsAt));
  }, [state.attendanceRecords, state.meetings, state.serverNow, member, period]);

  if (!member) return null;

  return (
    <div>
      <MemberHeader title="Rekap absensi" backHref="/dashboard" />
      <main className="px-5 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-fb-ink">
              Riwayat kehadiran
            </h1>
            <p aria-live="polite" className="mt-1 text-sm text-fb-ink-secondary">
              {rows.length} pertemuan · Terbaru lebih dulu
            </p>
          </div>
          <select
            aria-label="Ubah filter periode kehadiran"
            value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}
            className="h-11 w-full rounded-lg border border-fb-border bg-white px-3 text-sm font-semibold text-fb-ink sm:w-auto"
          >
            {Object.entries(periods).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </div>

        <Card className="mt-5 overflow-hidden">
          {rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-fb-ink-secondary">
              Belum ada riwayat kehadiran pada periode ini.
            </p>
          ) : (
            <ul className="divide-y divide-fb-border">
              {rows.map(({ record, meeting }) => (
                <li
                  key={meeting.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
                    <div className="hidden sm:block">
                      <DateTile date={meeting.startsAt} />
                    </div>
                    <div className="min-w-0 break-words">
                      {record &&
                      (record.status === "present" || record.status === "late") &&
                      (record.checkinMethod === "qr" || record.checkinMethod === "token") ? (
                        <Link
                          className="font-bold text-fb-blue underline-offset-4 hover:underline"
                          href={`/checkin/success?method=${record.checkinMethod}&recordId=${encodeURIComponent(record.id)}`}
                        >
                          {meeting.title} <span aria-hidden>↗</span>
                          <span className="sr-only"> · Buka bukti kehadiran</span>
                        </Link>
                      ) : (
                        <p className="font-semibold">{meeting.title}</p>
                      )}
                      <p className="mt-1 text-xs text-fb-ink-secondary">
                        {formatShortDateYear(meeting.startsAt)} · {formatTimeWib(meeting.startsAt)}
                        {meeting.isRequired === false && " · Opsional"}
                        {meeting.status === "ongoing" && " · Berlangsung"}
                      </p>
                    </div>
                  </div>
                  <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:gap-6">
                    <span className="text-[13px] text-fb-ink-secondary sm:text-sm">
                      {record?.checkedInAt
                        ? `${checkinMethodLabel(record.checkinMethod)} · ${formatTimeWib(record.checkedInAt)}`
                        : "Tanpa check-in"}
                    </span>
                    <StatusBadge
                      tone={record ? attendanceBadgeTone(record.status) : "neutral"}
                      minWidth={false}
                    >
                      {record ? attendanceStatusLabel(record.status, "member") : "Belum difinalisasi"}
                    </StatusBadge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </main>
    </div>
  );
}
