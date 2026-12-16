"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { StatusBadge, leaveBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { formatCompactTimestamp, leaveStatusLabel } from "@/lib/format";

export default function AdminPermissionsPage() {
  const { state } = useFlexMeet();
  const [filter, setFilter] = useState<"pending" | "all">("all");

  const pendingCount = useMemo(
    () => state.leaveRequests.filter((lr) => lr.status === "pending").length,
    [state.leaveRequests]
  );

  const rows = useMemo(() => {
    const userMap = new Map(state.users.map((u) => [u.id, u]));
    const meetingMap = new Map(state.meetings.map((m) => [m.id, m]));

    return state.leaveRequests
      .filter((lr) => (filter === "pending" ? lr.status === "pending" : true))
      .map((lr) => ({
        request: lr,
        user: userMap.get(lr.userId),
        meeting: lr.meetingId ? meetingMap.get(lr.meetingId) : undefined,
      }))
      // Only a missing user hides a row. Period requests never have a
      // meeting, and hiding them made the admin centre lose those requests.
      .filter(
        (
          x
        ): x is {
          request: typeof x.request;
          user: NonNullable<typeof x.user>;
          meeting: typeof x.meeting;
        } => Boolean(x.user)
      )
      .sort(
        (a, b) =>
          new Date(b.request.createdAt).getTime() -
          new Date(a.request.createdAt).getTime()
      );
  }, [state.leaveRequests, state.users, state.meetings, filter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Pengajuan izin
        </h1>
        <p className="mt-1 text-[14px] text-[#4a5d7a]">
          Periksa alasan, bukti, dan keputusan izin anggota.
        </p>
      </div>

      {/* Filter Tabs — Figma 1:2856 */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setFilter("pending")}
          className={`inline-flex h-[40px] items-center justify-center rounded-[8px] px-4 text-[13px] font-bold transition-colors cursor-pointer ${
            filter === "pending"
              ? "bg-[#183a71] text-white"
              : "border border-[#d8e2f2] bg-white text-[#162644] hover:bg-[#f7faff]"
          }`}
        >
          Menunggu · {pendingCount}
        </button>

        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`inline-flex h-[40px] items-center justify-center rounded-[8px] px-4 text-[13px] font-bold transition-colors cursor-pointer ${
            filter === "all"
              ? "bg-[#183a71] text-white"
              : "border border-[#d8e2f2] bg-white text-[#162644] hover:bg-[#f7faff]"
          }`}
        >
          Semua pengajuan
        </button>
      </div>

      {/* Permissions Queue Table */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Pengajuan terbaru
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse text-left">
            <thead>
              <tr className="h-[41px] bg-[#e8eff9] text-[12px] font-bold text-[#4a5d7a]">
                <th className="px-6 font-bold">Anggota</th>
                <th className="px-4 font-bold">Pertemuan</th>
                <th className="px-4 font-bold">Diajukan</th>
                <th className="px-4 font-bold">Bukti</th>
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
                    Tidak ada pengajuan izin pada filter ini.
                  </td>
                </tr>
              ) : (
                rows.map(({ request, user, meeting }) => {
                  const isPeriod = request.requestType === "period";
                  const periodLabel =
                    request.startDate && request.endDate
                      ? request.startDate === request.endDate
                        ? request.startDate
                        : `${request.startDate} – ${request.endDate}`
                      : "Rentang tanggal";
                  return (
                    <tr
                      key={request.id}
                      className="h-[62px] bg-white transition-colors hover:bg-[#f8fbff]"
                    >
                      <td className="px-6 font-bold text-[#162644]">
                        {user.name}
                      </td>
                      <td className="px-4 text-[#162644]">
                        {isPeriod ? (
                          <span>
                            <span className="mr-1.5 inline-flex items-center rounded-[4px] bg-[#e8eff9] px-1.5 py-0.5 text-[11px] font-bold text-[#2052a0]">
                              Periode
                            </span>
                            {periodLabel}
                          </span>
                        ) : (
                          meeting?.title || "Pertemuan FlexBox"
                        )}
                      </td>
                      <td className="px-4 text-[#4a5d7a]">
                        {formatCompactTimestamp(request.createdAt)}
                      </td>
                      <td className="px-4 text-[#4a5d7a]">
                        {request.evidenceName ? "1 foto" : "Tanpa foto"}
                      </td>
                      <td className="px-4">
                        <StatusBadge tone={leaveBadgeTone(request.status)}>
                          {leaveStatusLabel(request.status)}
                        </StatusBadge>
                      </td>
                      <td className="px-6">
                        <Link
                          href={`/admin/permissions/${request.id}`}
                          className="font-bold text-[#2052a0] hover:underline"
                        >
                          {request.status === "pending" ? "Tinjau →" : "Detail →"}
                        </Link>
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
