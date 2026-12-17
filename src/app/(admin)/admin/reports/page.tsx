"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { BarChart2, Calendar, Check, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  REPORT_RANGE_LABELS,
  computeReportSummary,
  computeReportTrend,
  type ReportRange,
} from "@/lib/reports";

export default function AdminReportsPage() {
  const { state } = useFlexMeet();
  const [range, setRange] = useState<ReportRange>("4weeks");

  const now = useMemo(() => state.serverNow ? new Date(state.serverNow) : new Date(), [state.serverNow]);
  const summary = useMemo(
    () => computeReportSummary(state.meetings, state.attendanceRecords, range, now),
    [state.meetings, state.attendanceRecords, range, now]
  );

  const bars = useMemo(
    () => computeReportTrend(state.meetings, state.attendanceRecords, range, now),
    [state.meetings, state.attendanceRecords, range, now]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
          Laporan kehadiran
        </h1>
        <p className="mt-1 text-[14px] text-fb-ink-secondary">
          Lihat tren kehadiran per pertemuan dan ringkasan anggota.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border border-fb-border bg-white p-1" role="group" aria-label="Rentang laporan">
          {(Object.keys(REPORT_RANGE_LABELS) as ReportRange[]).map(key => (
            <button key={key} type="button" onClick={() => setRange(key)} aria-pressed={key === range}
              className={`min-h-10 rounded-lg px-3 text-sm font-semibold ${key === range ? "bg-fb-navy text-white" : "text-fb-ink-secondary hover:bg-fb-bg"}`}>
              {REPORT_RANGE_LABELS[key]}
            </button>
          ))}
        </div>

        <Link
          href={range === "all" ? "/admin/reports/members" : `/admin/reports/members?range=${range}`}
          className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-fb-border bg-white px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-slate-50"
        >
          <Users className="h-[15px] w-[15px]" strokeWidth={1.9} />
          <span>Per anggota</span>
        </Link>
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[13px] text-fb-ink-secondary">Tingkat kehadiran</p>
            <BarChart2 className="h-[17px] w-[17px] text-fb-blue" strokeWidth={1.9} />
          </div>
          <p className="mt-2.5 text-[28px] font-bold leading-none text-fb-ink tabular-nums">
            {summary.rate.toFixed(2)}%
          </p>
          <p className="mt-2.5 text-[12px] text-fb-ink-secondary">Izin dan tinjauan dikecualikan</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[13px] text-fb-ink-secondary">Check-in tercatat</p>
            <Check className="h-[17px] w-[17px] text-fb-blue" strokeWidth={2.2} />
          </div>
          <p className="mt-2.5 text-[28px] font-bold leading-none text-fb-ink">
            {summary.totalCheckins}
          </p>
          <p className="mt-2.5 text-[12px] text-fb-ink-secondary">
            {summary.late} di antaranya terlambat
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[13px] text-fb-ink-secondary">Pertemuan selesai</p>
            <Calendar className="h-[17px] w-[17px] text-fb-blue" strokeWidth={1.9} />
          </div>
          <p className="mt-2.5 text-[28px] font-bold leading-none text-fb-ink">
            {summary.finishedMeetings}
          </p>
          <p className="mt-2.5 text-[12px] text-fb-ink-secondary">
            Hanya pertemuan wajib
          </p>
        </Card>
      </div>

      {/* Bottom 2-Column Section: Trend Bar Chart + Status Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Tren kehadiran
          </h2>
          <p className="mt-1 text-[13px] text-fb-ink-secondary">
            {range === "all"
              ? "Persentase peserta yang check-in per bulan"
              : "Persentase peserta yang check-in per pertemuan"}
          </p>

          {bars.length === 0 ? (
            <div className="mt-6 flex h-[212px] items-center justify-center rounded-[10px] border border-dashed border-fb-border bg-slate-50 px-4 text-center text-[13.5px] text-fb-ink-secondary">
              Belum ada data pertemuan selesai untuk rentang ini.
            </div>
          ) : (
            <div className="mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label="Grafik tren kehadiran">
              <div className="relative pl-10" style={{ minWidth: 40 + bars.length * 78 }}>
                {/* Plot area (185px exact scale for 0%-100%) */}
                <div className="relative h-[212px] pt-[27px]">
                  {/* Horizontal Y-Axis Gridlines */}
                  {[100, 75, 50, 25, 0].map((tick) => (
                    <div
                      key={tick}
                      className="pointer-events-none absolute inset-x-0 -left-10 flex items-center"
                      style={{ bottom: `${(tick / 100) * 185}px` }}
                    >
                      <span className="w-9 pr-2 text-right text-[11px] text-fb-ink-secondary">
                        {tick}%
                      </span>
                      <div className="h-px flex-1 bg-fb-slate-soft" />
                    </div>
                  ))}

                  {/* Bars aligned strictly to bottom=0px baseline */}
                  <div className="relative z-10 flex h-[185px] w-full items-end justify-around gap-2 px-1 sm:gap-3 sm:px-2">
                    {bars.map((bar, idx) => (
                      <div
                        key={`${bar.label}-${idx}`}
                        className="flex flex-1 max-w-[74px] flex-col items-center justify-end"
                      >
                        <span className="mb-1.5 text-[11px] font-bold leading-none text-fb-blue sm:text-xs tabular-nums">
                          {bar.pct}%
                        </span>
                        <div
                          className={`w-full shrink-0 rounded-t-[6px] transition-all duration-300 ${
                            bar.highlight ? "bg-fb-navy" : "bg-fb-blue"
                          }`}
                          style={{ height: `${Math.max(4, Math.round((bar.pct / 100) * 185))}px` }}
                          role="img"
                          aria-label={`${bar.label}: ${bar.pct}%`}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* X-Axis Labels */}
                <div className="mt-3 flex w-full items-center justify-around gap-2 px-1 sm:gap-3 sm:px-2">
                  {bars.map((bar, idx) => (
                    <span
                      key={`${bar.label}-${idx}`}
                      className="flex-1 max-w-[74px] truncate text-center text-[11px] text-fb-ink-secondary sm:text-[11.5px]"
                    >
                      {bar.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>

        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Rincian status
          </h2>

          <div className="mt-4 divide-y divide-fb-border">
            <div className="flex items-center justify-between py-3.5">
              <span className="text-[14px] text-fb-ink">Hadir</span>
              <StatusBadge tone="success" minWidth={false} className="min-w-[46px]">
                {summary.present}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="text-[14px] text-fb-ink">Terlambat</span>
              <StatusBadge tone="mid" minWidth={false} className="min-w-[46px]">
                {summary.late}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="text-[14px] text-fb-ink">Izin disetujui</span>
              <StatusBadge tone="neutral" minWidth={false} className="min-w-[46px]">
                {summary.excused}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="text-[14px] text-fb-ink">Menunggu tinjauan</span>
              <StatusBadge tone="mid" minWidth={false} className="min-w-[46px]">
                {summary.pendingReview}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="text-[14px] text-fb-ink">Tidak hadir</span>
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
