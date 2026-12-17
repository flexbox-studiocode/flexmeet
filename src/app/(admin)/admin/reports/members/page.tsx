"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { rangeStart, REPORT_RANGE_LABELS, type ReportRange } from "@/lib/reports";
import { ArrowLeft } from "lucide-react";
import { buildAttendanceReport } from "@/lib/attendance-report";
import { Card } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";

function MemberReport() {
  const query = useSearchParams().get("range");
  const initialRange: ReportRange = query === "4weeks" || query === "8weeks" ? query : "all";
  const [range, setRange] = useState<ReportRange>(initialRange);
  const { state } = useFlexMeet();

  const now = useMemo(
    () => (state.serverNow ? new Date(state.serverNow) : new Date()),
    [state.serverNow],
  );
  const memberStats = useMemo(
    () =>
      buildAttendanceReport(
        {
          members: state.users,
          meetings: state.meetings,
          records: state.attendanceRecords,
        },
        { start: rangeStart(range, now) },
        now,
      ).members,
    [state.users, state.meetings, state.attendanceRecords, range, now],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
          Laporan per anggota
        </h1>
        <p className="mt-1 text-[14px] text-fb-ink-secondary">
          {REPORT_RANGE_LABELS[range]}. Izin dan tinjauan tidak mengurangi persentase kehadiran.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/reports"
          className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-fb-border bg-white px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-fb-slate-muted"
        >
          <ArrowLeft className="h-[15px] w-[15px]" strokeWidth={2} />
          <span>Ringkasan pertemuan</span>
        </Link>

        <div
          className="flex flex-wrap gap-1 rounded-xl border border-fb-border bg-white p-1"
          role="group"
          aria-label="Rentang laporan"
        >
          {(Object.keys(REPORT_RANGE_LABELS) as ReportRange[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              aria-pressed={key === range}
              className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                key === range ? "bg-fb-navy text-white" : "text-fb-ink-secondary hover:bg-fb-bg"
              }`}
            >
              {REPORT_RANGE_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {/* Per Member Table */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-[18px] font-bold text-fb-ink">Kehadiran seluruh anggota</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="recap-table recap-stats report-members w-full border-collapse text-left">
            <thead>
              <tr className="h-[41px] bg-fb-slate-soft text-[12px] font-bold text-fb-ink-secondary">
                <th className="px-6 font-bold">Nama</th>
                <th className="px-4 font-bold">Hadir</th>
                <th className="px-4 font-bold">Terlambat</th>
                <th className="px-4 font-bold">Izin</th>
                <th className="px-4 font-bold">Tidak hadir</th>
                <th className="px-4 font-bold">Tinjauan</th>
                <th className="px-6 font-bold">Kehadiran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fb-border text-[13.5px]">
              {memberStats.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-fb-ink-secondary">
                    Belum ada anggota dalam periode ini.
                  </td>
                </tr>
              ) : (
                memberStats.map((row) => (
                  <tr
                    key={row.userId}
                    className="h-[60px] bg-white transition-colors hover:bg-fb-slate-muted"
                  >
                    <td className="px-6 font-bold text-fb-ink">
                      {row.name}
                      {row.memberCode && (
                        <span className="block text-[11.5px] font-normal text-fb-ink-secondary">
                          {row.memberCode}
                        </span>
                      )}
                    </td>
                    <td className="px-4 text-fb-ink tabular-nums">
                      <span className="recap-key" aria-hidden>
                        Hadir
                      </span>
                      {row.present}
                    </td>
                    <td className="px-4 text-fb-ink tabular-nums">
                      <span className="recap-key" aria-hidden>
                        Terlambat
                      </span>
                      {row.late}
                    </td>
                    <td className="px-4 text-fb-ink tabular-nums">
                      <span className="recap-key" aria-hidden>
                        Izin
                      </span>
                      {row.excused}
                    </td>
                    <td className="px-4 text-fb-ink tabular-nums">
                      <span className="recap-key" aria-hidden>
                        Tidak hadir
                      </span>
                      {row.absent}
                    </td>
                    <td className="px-4 text-fb-ink tabular-nums">
                      <span className="recap-key" aria-hidden>
                        Tinjauan
                      </span>
                      {row.pendingReview}
                    </td>
                    <td className="px-6 font-bold text-fb-blue tabular-nums">
                      <span className="recap-key" aria-hidden>
                        Kehadiran
                      </span>
                      {row.attendanceRate.toFixed(2)}%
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

export default function AdminReportsPerMemberPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
        </div>
      }
    >
      <MemberReport />
    </Suspense>
  );
}
