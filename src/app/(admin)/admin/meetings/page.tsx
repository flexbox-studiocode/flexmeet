"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, ScanLine, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { formatScheduleInline, meetingStatusLabel } from "@/lib/format";

export default function AdminMeetingsPage() {
  const { state } = useFlexMeet();
  const [filter, setFilter] = useState<"all" | "recurring">("all");

  const sessionByMeeting = useMemo(
    () => new Map(state.attendanceSessions.map((s) => [s.meetingId, s])),
    [state.attendanceSessions]
  );

  const meetings = useMemo(() => {
    const featuredIds = ["mtg-dec05", "mtg-dec12", "mtg-dec19", "mtg-dec02"];
    const list = state.meetings.filter((m) =>
      filter === "recurring" ? m.seriesId !== null : true
    );

    return [...list].sort((a, b) => {
      const ia = featuredIds.indexOf(a.id);
      const ib = featuredIds.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime();
    });
  }, [state.meetings, filter]);

  const scheduledMeeting =
    state.meetings.find((m) => m.id === "mtg-dec12") ||
    state.meetings.find((m) => m.status === "scheduled") ||
    state.meetings[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Pertemuan
          </h1>
          <p className="mt-1 text-[14px] text-[#4a5d7a]">
            Kelola jadwal satu kali, seri berulang, dan daftar peserta.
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

      {/* Filter & Quick Navigation Bar — Figma 1:954 */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`inline-flex h-[40px] items-center justify-center rounded-[8px] px-4 text-[13px] font-bold transition-colors cursor-pointer ${
            filter === "all"
              ? "bg-[#183a71] text-white"
              : "border border-[#d8e2f2] bg-white text-[#162644] hover:bg-[#f7faff]"
          }`}
        >
          Semua jadwal
        </button>

        <button
          type="button"
          onClick={() => setFilter("recurring")}
          className={`inline-flex h-[40px] items-center justify-center rounded-[8px] px-4 text-[13px] font-bold transition-colors cursor-pointer ${
            filter === "recurring"
              ? "bg-[#183a71] text-white"
              : "border border-[#d8e2f2] bg-white text-[#162644] hover:bg-[#f7faff]"
          }`}
        >
          Seri berulang
        </button>

        {scheduledMeeting && (
          <>
            <Link
              href={`/admin/meetings/${scheduledMeeting.id}/participants`}
              className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
            >
              <Users className="h-[15px] w-[15px]" strokeWidth={1.9} />
              <span>Daftar peserta</span>
            </Link>

            <Link
              href={`/admin/attendance/open?meetingId=${scheduledMeeting.id}`}
              className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
            >
              <ScanLine className="h-[15px] w-[15px]" strokeWidth={1.9} />
              <span>Atur absensi</span>
            </Link>
          </>
        )}
      </div>

      {/* Meetings Table */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Daftar pertemuan
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse text-left">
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
              {meetings.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-[#4a5d7a]"
                  >
                    Belum ada jadwal pertemuan pada filter ini.
                  </td>
                </tr>
              ) : (
                meetings.map((meeting) => {
                  const ses = sessionByMeeting.get(meeting.id);
                  const statusLabel = meetingStatusLabel(
                    meeting.status,
                    ses?.status
                  );
                  const isOpen = statusLabel === "Dibuka";
                  const isDone = statusLabel === "Selesai";

                  return (
                    <tr
                      key={meeting.id}
                      className="h-[64px] bg-white transition-colors hover:bg-[#f8fbff]"
                    >
                      <td className="px-6 font-bold text-[#162644]">
                        {meeting.title}
                      </td>
                      <td className="px-4 text-[#4a5d7a]">
                        {formatScheduleInline(meeting.startsAt)}
                      </td>
                      <td className="px-4 text-[#162644]">
                        {meeting.recurrenceLabel}
                      </td>
                      <td className="px-4 text-[#162644]">
                        {meeting.participantIds.length}
                      </td>
                      <td className="px-4">
                        <StatusBadge tone={isOpen ? "blue" : "neutral"}>
                          {statusLabel}
                        </StatusBadge>
                      </td>
                      <td className="px-6">
                        {isOpen ? (
                          <Link
                            href={`/admin/attendance?meetingId=${meeting.id}`}
                            className="font-bold text-[#2052a0] hover:underline"
                          >
                            Kelola →
                          </Link>
                        ) : isDone ? (
                          <Link
                            href={`/admin/records?meetingId=${meeting.id}`}
                            className="font-bold text-[#2052a0] hover:underline"
                          >
                            Rekap →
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
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
