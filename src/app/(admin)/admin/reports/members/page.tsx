"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";

export default function AdminReportsPerMemberPage() {
  const { state } = useFlexMeet();

  const memberStats = useMemo(() => {
    const featuredIds = ["usr-nara", "usr-bayu", "usr-ayu", "usr-dimas", "usr-intan"];
    const members = state.users
      .filter((u) => u.role === "member")
      .sort((a, b) => {
        const ia = featuredIds.indexOf(a.id);
        const ib = featuredIds.indexOf(b.id);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.name.localeCompare(b.name);
      });

    return members.map((member) => {
      const recs = state.attendanceRecords.filter((r) => r.userId === member.id);
      const present = recs.filter((r) => r.status === "present").length;
      const late = recs.filter((r) => r.status === "late").length;
      const excused = recs.filter((r) => r.status === "excused").length;
      const absent = recs.filter(
        (r) => r.status === "absent" || r.status === "pending_review"
      ).length;
      const total = present + late + excused + absent;
      const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

      return {
        member,
        present,
        late,
        excused,
        absent,
        rate,
      };
    });
  }, [state.users, state.attendanceRecords]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Laporan per anggota
        </h1>
        <p className="mt-1 text-[14px] text-[#4a5d7a]">
          Berapa kali tiap anggota hadir, terlambat, atau izin.
        </p>
      </div>

      <div>
        <Link
          href="/admin/reports"
          className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
        >
          <ArrowLeft className="h-[15px] w-[15px]" strokeWidth={2} />
          <span>Ringkasan pertemuan</span>
        </Link>
      </div>

      {/* Per Member Table — Figma 1:3306 */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Kehadiran seluruh anggota
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead>
              <tr className="h-[41px] bg-[#e8eff9] text-[12px] font-bold text-[#4a5d7a]">
                <th className="px-6 font-bold">Nama</th>
                <th className="px-4 font-bold">Hadir</th>
                <th className="px-4 font-bold">Terlambat</th>
                <th className="px-4 font-bold">Izin</th>
                <th className="px-4 font-bold">Tidak hadir</th>
                <th className="px-6 font-bold">Kehadiran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d8e2f2] text-[13.5px]">
              {memberStats.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-[#4a5d7a]"
                  >
                    Belum ada data anggota.
                  </td>
                </tr>
              ) : (
                memberStats.map((row) => (
                  <tr
                    key={row.member.id}
                    className="h-[60px] bg-white transition-colors hover:bg-[#f8fbff]"
                  >
                    <td className="px-6 font-bold text-[#162644]">
                      {row.member.name}
                    </td>
                    <td className="px-4 text-[#162644]">{row.present}</td>
                    <td className="px-4 text-[#162644]">{row.late}</td>
                    <td className="px-4 text-[#162644]">{row.excused}</td>
                    <td className="px-4 text-[#162644]">{row.absent}</td>
                    <td className="px-6 font-bold text-[#2052a0]">
                      {row.rate}%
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
