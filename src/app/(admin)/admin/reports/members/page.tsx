"use client";

import React, { Suspense, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { rangeStart, REPORT_RANGE_LABELS } from "@/lib/reports";
import { ArrowLeft } from "lucide-react";
import { buildAttendanceReport } from "@/lib/attendance-report";
import { Card } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";

function MemberReport() {
  const query = useSearchParams().get("range");
  const range = query === "4weeks" || query === "8weeks" ? query : "all";
  const { state } = useFlexMeet();

  const now = useMemo(() => state.serverNow ? new Date(state.serverNow) : new Date(), [state.serverNow]);
  const memberStats = useMemo(() => buildAttendanceReport({
    members: state.users,
    meetings: state.meetings,
    records: state.attendanceRecords,
  }, { start: rangeStart(range, now) }, now).members,
  [state.users, state.meetings, state.attendanceRecords, range, now]);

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

      <div>
        <Link
          href="/admin/reports"
          className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-fb-border bg-white px-4 text-[13px] font-bold text-fb-ink transition-colors hover:bg-slate-50"
        >
          <ArrowLeft className="h-[15px] w-[15px]" strokeWidth={2} />
          <span>Ringkasan pertemuan</span>
        </Link>
      </div>

      {/* Per Member Table — Figma 1:3306 */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Kehadiran seluruh anggota
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left">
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
                  <td
                    colSpan={7}
                    className="px-6 py-8 text-center text-fb-ink-secondary"
                  >
                    Belum ada anggota dalam periode ini.
                  </td>
                </tr>
              ) : (
                memberStats.map((row) => (
                  <tr
                    key={row.userId}
                    className="h-[60px] bg-white transition-colors hover:bg-slate-50"
                  >
                    <td className="px-6 font-bold text-fb-ink">
                      {row.name}
                    </td>
                    <td className="px-4 text-fb-ink">{row.present}</td>
                    <td className="px-4 text-fb-ink">{row.late}</td>
                    <td className="px-4 text-fb-ink">{row.excused}</td>
                    <td className="px-4 text-fb-ink">{row.absent}</td>
                    <td className="px-4 text-fb-ink">{row.pendingReview}</td>
                    <td className="px-6 font-bold text-fb-blue">
                      {row.attendanceRate}%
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
  return <Suspense fallback={<p role="status">Memuat laporan...</p>}><MemberReport /></Suspense>;
}
