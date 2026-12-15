"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Calendar, Clock } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  attendanceStatusLabel,
  checkinMethodLabel,
  formatShortDate,
  formatTimeWib,
} from "@/lib/format";

function AdminRecordsContent() {
  const searchParams = useSearchParams();
  const meetingIdParam = searchParams.get("meetingId");
  const { state } = useFlexMeet();

  const selectableMeetings = useMemo(
    () =>
      state.meetings
        .filter((m) => m.status === "ongoing" || m.status === "completed")
        .sort(
          (a, b) =>
            new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime()
        ),
    [state.meetings]
  );

  const [selectedMeetingId, setSelectedMeetingId] = useState(
    () =>
      (meetingIdParam &&
      selectableMeetings.some((m) => m.id === meetingIdParam)
        ? meetingIdParam
        : selectableMeetings[0]?.id) || ""
  );

  useEffect(() => {
    if (selectableMeetings.length === 0) {
      if (selectedMeetingId) setSelectedMeetingId("");
      return;
    }
    if (
      meetingIdParam &&
      selectableMeetings.some((m) => m.id === meetingIdParam)
    ) {
      if (selectedMeetingId !== meetingIdParam) {
        setSelectedMeetingId(meetingIdParam);
      }
      return;
    }
    if (!selectableMeetings.some((m) => m.id === selectedMeetingId)) {
      setSelectedMeetingId(selectableMeetings[0].id);
    }
  }, [meetingIdParam, selectableMeetings, selectedMeetingId]);

  const rows = useMemo(() => {
    const userMap = new Map(state.users.map((u) => [u.id, u]));
    const featuredOrder = [
      "usr-nara",
      "usr-bayu",
      "usr-ayu",
      "usr-dimas",
      "usr-intan",
    ];
    const records = state.attendanceRecords
      .filter((r) => r.meetingId === selectedMeetingId)
      .map((r) => ({ record: r, user: userMap.get(r.userId) }))
      .filter(
        (x): x is { record: typeof x.record; user: NonNullable<typeof x.user> } =>
          Boolean(x.user)
      )
      .sort((a, b) => {
        const ia = featuredOrder.indexOf(a.user.id);
        const ib = featuredOrder.indexOf(b.user.id);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.user.name.localeCompare(b.user.name);
      });

    return records;
  }, [state.attendanceRecords, state.users, selectedMeetingId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Rekap kehadiran
        </h1>
        <p className="mt-1 text-[14px] text-[#4a5d7a]">
          Lihat catatan per peserta dan riwayat perubahan.
        </p>
      </div>

      {/* Meeting selector + Log koreksi — Figma 1:2632 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative inline-flex items-center">
          <Calendar
            className="pointer-events-none absolute left-3.5 h-[15px] w-[15px] text-[#162644]"
            strokeWidth={1.9}
          />
          <select
            aria-label="Pilih pertemuan"
            value={selectedMeetingId}
            onChange={(e) => setSelectedMeetingId(e.target.value)}
            className="h-[42px] appearance-none rounded-[8px] border border-[#d8e2f2] bg-white pl-10 pr-8 text-[13.5px] font-bold text-[#162644] focus:border-[#2052a0] focus:outline-none cursor-pointer"
          >
            {selectableMeetings.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} · {formatShortDate(m.startsAt)}
              </option>
            ))}
          </select>
        </div>

        <Link
          href={
            selectedMeetingId
              ? `/admin/records/logs?meetingId=${selectedMeetingId}`
              : "/admin/records/logs"
          }
          className="inline-flex h-[42px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13.5px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
        >
          <Clock className="h-[15px] w-[15px]" strokeWidth={1.9} />
          <span>Log koreksi</span>
        </Link>
      </div>

      {/* Attendance Table */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Daftar kehadiran peserta
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse text-left">
            <thead>
              <tr className="h-[41px] bg-[#e8eff9] text-[12px] font-bold text-[#4a5d7a]">
                <th className="px-6 font-bold">Nama anggota</th>
                <th className="px-4 font-bold">Kode</th>
                <th className="px-4 font-bold">Waktu check-in</th>
                <th className="px-4 font-bold">Metode</th>
                <th className="px-4 font-bold">Status</th>
                <th className="px-6 font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d8e2f2] text-[13.5px]">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-[#4a5d7a]"
                  >
                    Belum ada catatan kehadiran untuk pertemuan ini.
                  </td>
                </tr>
              ) : (
                rows.map(({ record, user }) => (
                  <tr
                    key={record.id}
                    className="h-[60px] bg-white transition-colors hover:bg-[#f8fbff]"
                  >
                    <td className="px-6 font-bold text-[#162644]">
                      {user.name}
                    </td>
                    <td className="px-4 text-[#4a5d7a]">
                      {user.memberCode || "—"}
                    </td>
                    <td className="px-4 text-[#4a5d7a]">
                      {record.checkedInAt
                        ? formatTimeWib(record.checkedInAt)
                        : "—"}
                    </td>
                    <td className="px-4 text-[#4a5d7a]">
                      {checkinMethodLabel(record.checkinMethod)}
                    </td>
                    <td className="px-4">
                      <StatusBadge tone={attendanceBadgeTone(record.status)}>
                        {attendanceStatusLabel(record.status, "admin")}
                      </StatusBadge>
                    </td>
                    <td className="px-6">
                      <Link
                        href={`/admin/records/${record.id}/correct`}
                        className="font-bold text-[#2052a0] hover:underline"
                      >
                        Koreksi →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default function AdminRecordsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d8e2f2] border-t-[#183a71]" />
        </div>
      }
    >
      <AdminRecordsContent />
    </Suspense>
  );
}
