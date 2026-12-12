"use client";

import React, { useMemo, useState } from "react";
import { Calendar, Clock } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Card } from "@/components/ui/Card";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  attendanceStatusLabel,
  checkinMethodLabel,
  formatShortDate,
  formatTimeWib,
} from "@/lib/format";

type PeriodFilter = "4weeks" | "all" | "attended";

const PERIOD_LABELS: Record<PeriodFilter, string> = {
  "4weeks": "4 minggu terakhir",
  all: "Semua pertemuan",
  attended: "Hanya yang dihadiri",
};

export default function MemberAttendancePage() {
  const { state, currentUser } = useFlexMeet();
  const [period, setPeriod] = useState<PeriodFilter>("4weeks");

  const member = currentUser?.role === "member" ? currentUser : null;

  const rows = useMemo(() => {
    if (!member) return [];
    const meetingMap = new Map(state.meetings.map((m) => [m.id, m]));
    const memberRecords = state.attendanceRecords
      .filter((r) => r.userId === member.id)
      .map((r) => ({ record: r, meeting: meetingMap.get(r.meetingId) }))
      .filter(
        (item): item is { record: typeof item.record; meeting: NonNullable<typeof item.meeting> } =>
          Boolean(item.meeting)
      )
      .sort(
        (a, b) =>
          new Date(b.meeting.startsAt).getTime() -
          new Date(a.meeting.startsAt).getTime()
      );

    if (period === "attended") {
      return memberRecords.filter(
        (x) => x.record.status === "present" || x.record.status === "late"
      );
    }
    if (period === "4weeks") {
      return memberRecords.slice(0, 6);
    }
    return memberRecords;
  }, [state.attendanceRecords, state.meetings, member, period]);

  if (!member) return null;

  const cyclePeriod = () => {
    setPeriod((prev) =>
      prev === "4weeks" ? "all" : prev === "all" ? "attended" : "4weeks"
    );
  };

  return (
    <div>
      <MemberHeader title="Rekap absensi" backHref="/dashboard" />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644] lg:text-[26px]">
          Riwayat kehadiran
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Pantau status dan metode check-in.
        </p>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={cyclePeriod}
            aria-label="Ubah filter periode kehadiran"
            className="inline-flex h-[40px] items-center gap-2.5 rounded-[8px] border border-[#d8e2f2] bg-white px-3.5 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff] cursor-pointer"
          >
            <Calendar className="h-[15px] w-[15px] text-[#162644]" strokeWidth={1.9} />
            <span>{PERIOD_LABELS[period]}</span>
          </button>
          <span className="text-[13px] text-[#4a5d7a]">
            {rows.length} pertemuan
          </span>
        </div>

        {/* Mobile: card list */}
        <div className="mt-4 space-y-3 lg:hidden">
          {rows.length === 0 ? (
            <Card className="p-6 text-center text-[13.5px] text-[#4a5d7a]">
              Belum ada riwayat kehadiran pada periode ini.
            </Card>
          ) : (
            rows.map(({ record, meeting }) => {
              const subtitle =
                record.checkedInAt && record.checkinMethod
                  ? `${formatShortDate(meeting.startsAt)} · ${formatTimeWib(record.checkedInAt)} · ${checkinMethodLabel(record.checkinMethod)}`
                  : `${formatShortDate(meeting.startsAt)} · tanpa check-in`;

              return (
                <Card
                  key={record.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
                      <Clock className="h-[16px] w-[16px]" strokeWidth={1.9} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold text-[#162644]">
                        {meeting.title}
                      </p>
                      <p className="mt-0.5 truncate text-[12px] text-[#4a5d7a]">
                        {subtitle}
                      </p>
                    </div>
                  </div>
                  <StatusBadge tone={attendanceBadgeTone(record.status)}>
                    {attendanceStatusLabel(record.status, "member")}
                  </StatusBadge>
                </Card>
              );
            })
          )}
        </div>

        {/* Desktop: table */}
        <Card className="mt-4 hidden overflow-hidden lg:block">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="h-[44px] bg-[#e8eff9] text-[12px] font-bold text-[#4a5d7a]">
                  <th className="px-6 font-bold">Pertemuan</th>
                  <th className="px-4 font-bold">Tanggal</th>
                  <th className="px-4 font-bold">Waktu check-in</th>
                  <th className="px-4 font-bold">Metode</th>
                  <th className="px-6 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d8e2f2] text-[13px]">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-10 text-center text-[#4a5d7a]"
                    >
                      Belum ada riwayat kehadiran pada periode ini.
                    </td>
                  </tr>
                ) : (
                  rows.map(({ record, meeting }) => (
                    <tr key={record.id} className="h-[54px] bg-white">
                      <td className="px-6 font-bold text-[#162644]">
                        {meeting.title}
                      </td>
                      <td className="px-4 text-[#4a5d7a]">
                        {formatShortDate(meeting.startsAt)}
                      </td>
                      <td className="px-4 text-[#4a5d7a]">
                        {record.checkedInAt
                          ? formatTimeWib(record.checkedInAt)
                          : "—"}
                      </td>
                      <td className="px-4 text-[#4a5d7a]">
                        {record.checkinMethod
                          ? checkinMethodLabel(record.checkinMethod)
                          : "—"}
                      </td>
                      <td className="px-6">
                        <StatusBadge tone={attendanceBadgeTone(record.status)}>
                          {attendanceStatusLabel(record.status, "member")}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </main>
    </div>
  );
}
