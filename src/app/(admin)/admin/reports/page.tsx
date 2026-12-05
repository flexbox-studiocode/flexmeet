"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { BarChart2, Calendar, Check, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";

type ReportRange = "4weeks" | "8weeks" | "all";

const RANGE_LABELS: Record<ReportRange, string> = {
  "4weeks": "4 minggu terakhir",
  "8weeks": "8 minggu terakhir",
  all: "Semua periode",
};

const TREND_BY_RANGE: Record<
  ReportRange,
  Array<{ label: string; pct: number; highlight?: boolean }>
> = {
  "4weeks": [
    { label: "14 Nov", pct: 78 },
    { label: "21 Nov", pct: 92 },
    { label: "28 Nov", pct: 84 },
    { label: "5 Des", pct: 78, highlight: true },
  ],
  "8weeks": [
    { label: "17 Okt", pct: 81 },
    { label: "31 Okt", pct: 86 },
    { label: "14 Nov", pct: 78 },
    { label: "21 Nov", pct: 92 },
    { label: "28 Nov", pct: 84 },
    { label: "5 Des", pct: 78, highlight: true },
  ],
  all: [
    { label: "Sep", pct: 80 },
    { label: "Okt", pct: 85 },
    { label: "Nov", pct: 84 },
    { label: "Des", pct: 83, highlight: true },
  ],
};

export default function AdminReportsPage() {
  const { state } = useFlexMeet();
  const [range, setRange] = useState<ReportRange>("4weeks");

  const summary = useMemo(() => {
    const validMeetingIds = new Set(
      state.meetings
        .filter((m) => m.status !== "cancelled")
        .map((m) => m.id)
    );
    const validRecords = state.attendanceRecords.filter((r) =>
      validMeetingIds.has(r.meetingId)
    );
    const present = validRecords.filter((r) => r.status === "present").length;
    const late = validRecords.filter((r) => r.status === "late").length;
    const excused = validRecords.filter((r) => r.status === "excused").length;
    const absent = validRecords.filter(
      (r) => r.status === "absent" || r.status === "pending_review"
    ).length;

    const totalCheckins = present + late;
    const totalRecords = validRecords.length;
    const rate =
      totalRecords > 0 ? Math.round((totalCheckins / totalRecords) * 100) : 83;
    const finishedMeetings = state.meetings.filter(
      (m) => m.status === "completed" || m.status === "ongoing"
    ).length;

    return {
      rate,
      totalCheckins,
      present,
      late,
      excused,
      absent,
      finishedMeetings,
    };
  }, [state.meetings, state.attendanceRecords]);

  const cycleRange = () => {
    setRange((prev) =>
      prev === "4weeks" ? "8weeks" : prev === "8weeks" ? "all" : "4weeks"
    );
  };

  const bars = TREND_BY_RANGE[range];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Laporan kehadiran
        </h1>
        <p className="mt-1 text-[14px] text-[#4a5d7a]">
          Lihat tren kehadiran per pertemuan dan ringkasan anggota.
        </p>
      </div>

      {/* Controls — Figma 1:3199 */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={cycleRange}
          className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff] cursor-pointer"
        >
          <Calendar className="h-[15px] w-[15px]" strokeWidth={1.9} />
          <span>{RANGE_LABELS[range]}</span>
        </button>

        <Link
          href="/admin/reports/members"
          className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
        >
          <Users className="h-[15px] w-[15px]" strokeWidth={1.9} />
          <span>Per anggota</span>
        </Link>
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[13px] text-[#4a5d7a]">Tingkat kehadiran</p>
            <BarChart2 className="h-[17px] w-[17px] text-[#2052a0]" strokeWidth={1.9} />
          </div>
          <p className="mt-2.5 text-[28px] font-bold leading-none text-[#162644]">
            {summary.rate}%
          </p>
          <p className="mt-2.5 text-[12px] text-[#4a5d7a]">Hadir + terlambat</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[13px] text-[#4a5d7a]">Check-in tercatat</p>
            <Check className="h-[17px] w-[17px] text-[#2052a0]" strokeWidth={2.2} />
          </div>
          <p className="mt-2.5 text-[28px] font-bold leading-none text-[#162644]">
            {summary.totalCheckins}
          </p>
          <p className="mt-2.5 text-[12px] text-[#4a5d7a]">
            {summary.late} di antaranya terlambat
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[13px] text-[#4a5d7a]">Pertemuan selesai</p>
            <Calendar className="h-[17px] w-[17px] text-[#2052a0]" strokeWidth={1.9} />
          </div>
          <p className="mt-2.5 text-[28px] font-bold leading-none text-[#162644]">
            {summary.finishedMeetings}
          </p>
          <p className="mt-2.5 text-[12px] text-[#4a5d7a]">
            Pertemuan batal dikecualikan
          </p>
        </Card>
      </div>

      {/* Bottom 2-Column Section: Trend Bar Chart + Status Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Tren kehadiran
          </h2>
          <p className="mt-1 text-[13px] text-[#4a5d7a]">
            Persentase peserta yang check-in per minggu
          </p>

          {/* Accessible Bar Chart matching Figma exact palette (#deebff & #183a71) */}
          <div className="mt-6">
            <div className="relative pl-10">
              {/* Plot area (185px exact scale for 0%-100%) */}
              <div className="relative h-[212px] pt-[27px]">
                {/* Horizontal Y-Axis Gridlines */}
                {[100, 75, 50, 25, 0].map((tick) => (
                  <div
                    key={tick}
                    className="pointer-events-none absolute inset-x-0 -left-10 flex items-center"
                    style={{ bottom: `${(tick / 100) * 185}px` }}
                  >
                    <span className="w-9 pr-2 text-right text-[11px] text-[#4a5d7a]">
                      {tick}%
                    </span>
                    <div className="h-px flex-1 bg-[#e8eff9]" />
                  </div>
                ))}

                {/* Bars aligned strictly to bottom=0px baseline */}
                <div className="relative z-10 flex h-[185px] w-full items-end justify-around gap-3 px-2">
                  {bars.map((bar) => (
                    <div
                      key={bar.label}
                      className="flex flex-1 max-w-[74px] flex-col items-center justify-end"
                    >
                      <span className="mb-1.5 text-[11.5px] font-bold leading-none text-[#2052a0]">
                        {bar.pct}%
                      </span>
                      <div
                        className={`w-full shrink-0 rounded-t-[6px] transition-all duration-300 ${
                          bar.highlight ? "bg-[#183a71]" : "bg-[#deebff]"
                        }`}
                        style={{ height: `${Math.round((bar.pct / 100) * 185)}px` }}
                        role="img"
                        aria-label={`${bar.label}: ${bar.pct}%`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* X-Axis Labels */}
              <div className="mt-3 flex w-full items-center justify-around gap-3 px-2">
                {bars.map((bar) => (
                  <span
                    key={bar.label}
                    className="flex-1 max-w-[74px] text-center text-[11.5px] text-[#4a5d7a] whitespace-nowrap"
                  >
                    {bar.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Rincian status
          </h2>

          <div className="mt-4 divide-y divide-[#d8e2f2]">
            <div className="flex items-center justify-between py-4">
              <span className="text-[14px] text-[#162644]">Hadir</span>
              <StatusBadge tone="blue" minWidth={false} className="min-w-[46px]">
                {summary.present}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-4">
              <span className="text-[14px] text-[#162644]">Terlambat</span>
              <StatusBadge tone="mid" minWidth={false} className="min-w-[46px]">
                {summary.late}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-4">
              <span className="text-[14px] text-[#162644]">Izin disetujui</span>
              <StatusBadge tone="neutral" minWidth={false} className="min-w-[46px]">
                {summary.excused}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-4">
              <span className="text-[14px] text-[#162644]">Tidak hadir</span>
              <StatusBadge tone="muted" minWidth={false} className="min-w-[46px]">
                {summary.absent}
              </StatusBadge>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
