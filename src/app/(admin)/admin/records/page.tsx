"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Calendar, Clock, Download, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { buildAttendanceReport } from "@/lib/attendance-report";
import {
  attendanceStatusLabel,
  checkinMethodLabel,
  formatShortDate,
  formatTimeWib,
} from "@/lib/format";
import type { AccountStatus, AttendanceStatus } from "@/lib/types";

type Mode = "members" | "meetings";
type AccountFilter = "all" | AccountStatus;

function AdminRecordsContent() {
  const { state } = useFlexMeet();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>("meetings");
  const [query, setQuery] = useState("");
  const [meetingFilter, setMeetingFilter] = useState(
    searchParams.get("meetingId") ?? ""
  );
  const [statusFilter, setStatusFilter] = useState<"all" | AttendanceStatus>("all");
  const [accountFilter, setAccountFilter] = useState<AccountFilter>("all");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [page, setPage] = useState(1);
  // Frozen per mount so the report window cannot flicker between renders.
  const [now] = useState(() => new Date());
  const pageSize = 25;

  const meetings = useMemo(
    () => state.meetings.filter((meeting) => meeting.status !== "cancelled"),
    [state.meetings]
  );

  // Attendance record id per (meeting, member) for the correction deep-link.
  const recordIdByKey = useMemo(
    () =>
      new Map(
        state.attendanceRecords.map((record) => [
          `${record.meetingId}:${record.userId}`,
          record.id,
        ])
      ),
    [state.attendanceRecords]
  );

  // Same pure computation the server API and Excel export use. The page never
  // re-implements the qualifying-meeting or rate formula, so the table, the
  // summary cards and the export always agree.
  const report = useMemo(
    () =>
      buildAttendanceReport(
        {
          members: state.users.map((member) => ({
            id: member.id,
            name: member.name,
            memberCode: member.memberCode,
            accountStatus: member.accountStatus,
            role: member.role,
          })),
          meetings: state.meetings.map((meeting) => ({
            id: meeting.id,
            title: meeting.title,
            startsAt: meeting.startsAt,
            status: meeting.status,
            isRequired: meeting.isRequired,
            participantIds: meeting.participantIds,
          })),
          records: state.attendanceRecords.map((record) => ({
            meetingId: record.meetingId,
            userId: record.userId,
            status: record.status,
            checkedInAt: record.checkedInAt,
            checkinMethod: record.checkinMethod,
            adminNote: record.adminNote,
          })),
        },
        {
          start: start || undefined,
          end: end || undefined,
          meetingId: meetingFilter || undefined,
          status: statusFilter,
          accountStatus: accountFilter,
          q: query || undefined,
        },
        now
      ),
    [
      state.users,
      state.meetings,
      state.attendanceRecords,
      start,
      end,
      meetingFilter,
      statusFilter,
      accountFilter,
      query,
      now,
    ]
  );

  const summary = report.summary;
  const filteredRows = mode === "members" ? report.members : report.attendance;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const setFilter = <T,>(setter: (value: T) => void, value: T) => {
    setter(value);
    setPage(1);
  };

  // Filter/actions mirror the meeting filter from the URL so the legacy
  // deep-link (`?meetingId=`) still works, and the correction log keeps the
  // selected meeting context.
  const activeMeetingId = meetingFilter;

  const exportReport = async () => {
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    if (meetingFilter) params.set("meetingId", meetingFilter);
    if (accountFilter !== "all") params.set("accountStatus", accountFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (query) params.set("q", query);
    const response = await fetch(`/api/admin/reports/attendance/export?${params}`, {
      credentials: "include",
    });
    if (!response.ok) return;
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = "flexbox-rekap-kehadiran.xlsx";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Rekap kehadiran
          </h1>
          <p className="mt-1 text-[14px] text-[#4a5d7a]">
            Hanya pertemuan wajib yang sudah selesai masuk denominator. Izin
            disetujui dan tinjauan tertunda dikecualikan dari persentase.
          </p>
        </div>
        <button
          type="button"
          onClick={exportReport}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2052a0] px-4 text-sm font-bold text-white hover:bg-[#183a71]"
        >
          <Download size={16} /> Ekspor Excel
        </button>
        <Link
          href={
            activeMeetingId
              ? `/admin/records/logs?meetingId=${activeMeetingId}`
              : "/admin/records/logs"
          }
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d8e2f2] bg-white px-4 text-sm font-bold text-[#162644] hover:bg-[#f7faff]"
        >
          <Clock size={16} /> Log koreksi
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {(
          [
            ["Anggota", summary.totalMembers],
            ["Pertemuan wajib", summary.qualifyingMeetings],
            ["Hadir", summary.present],
            ["Terlambat", summary.late],
            ["Izin", summary.excused],
            ["Tidak hadir", summary.absent],
            ["Kehadiran", `${summary.attendanceRate.toFixed(2)}%`],
          ] as const
        ).map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-xs text-[#4a5d7a]">{label}</p>
            <p className="mt-2 text-2xl font-bold text-[#162644]">{value}</p>
          </Card>
        ))}
      </div>

      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap gap-3">
          <label className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              aria-label="Cari anggota atau pertemuan"
              placeholder="Cari nama, kode, pertemuan"
              value={query}
              onChange={(event) => setFilter(setQuery, event.target.value)}
              className="h-10 rounded-lg border border-[#d8e2f2] pl-9 pr-3 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Calendar size={16} />
            <input
              aria-label="Tanggal mulai"
              type="date"
              value={start}
              onChange={(event) => setFilter(setStart, event.target.value)}
              className="h-10 rounded-lg border border-[#d8e2f2] px-2"
            />
            <span>s/d</span>
            <input
              aria-label="Tanggal akhir"
              type="date"
              value={end}
              onChange={(event) => setFilter(setEnd, event.target.value)}
              className="h-10 rounded-lg border border-[#d8e2f2] px-2"
            />
          </label>
          <select
            aria-label="Filter pertemuan"
            value={meetingFilter}
            onChange={(event) => setFilter(setMeetingFilter, event.target.value)}
            className="h-10 rounded-lg border border-[#d8e2f2] px-3 text-sm"
          >
            <option value="">Semua pertemuan</option>
            {meetings.map((meeting) => (
              <option key={meeting.id} value={meeting.id}>
                {meeting.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter status anggota"
            value={accountFilter}
            onChange={(event) =>
              setFilter(setAccountFilter, event.target.value as AccountFilter)
            }
            className="h-10 rounded-lg border border-[#d8e2f2] px-3 text-sm"
          >
            <option value="all">Semua akun</option>
            <option value="active">Aktif</option>
            <option value="invited">Diundang</option>
            <option value="suspended">Ditangguhkan</option>
            <option value="archived">Diarsipkan</option>
          </select>
          <select
            aria-label="Filter status kehadiran"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as "all" | AttendanceStatus);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-[#d8e2f2] px-3 text-sm"
          >
            <option value="all">Semua status</option>
            {(
              [
                "present",
                "late",
                "excused",
                "absent",
                "pending_review",
              ] as AttendanceStatus[]
            ).map((status) => (
              <option key={status} value={status}>
                {attendanceStatusLabel(status, "admin")}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2" role="tablist" aria-label="Tampilan rekap">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "members"}
            onClick={() => {
              setMode("members");
              setPage(1);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-bold ${
              mode === "members"
                ? "bg-[#2052a0] text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            Per anggota
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "meetings"}
            onClick={() => {
              setMode("meetings");
              setPage(1);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-bold ${
              mode === "meetings"
                ? "bg-[#2052a0] text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            Per pertemuan
          </button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead>
              <tr className="h-11 bg-[#e8eff9] text-xs font-bold text-[#4a5d7a]">
                {mode === "members" ? (
                  <>
                    <th className="px-4">Nama</th>
                    <th className="px-4">Kode</th>
                    <th className="px-4">Wajib</th>
                    <th className="px-4">Hadir</th>
                    <th className="px-4">Terlambat</th>
                    <th className="px-4">Izin</th>
                    <th className="px-4">Tidak hadir</th>
                    <th className="px-4">Tinjauan</th>
                    <th className="px-4">Persentase</th>
                  </>
                ) : (
                  <>
                    <th className="px-4">Nama</th>
                    <th className="px-4">Kode</th>
                    <th className="px-4">Pertemuan</th>
                    <th className="px-4">Tanggal</th>
                    <th className="px-4">Check-in</th>
                    <th className="px-4">Metode</th>
                    <th className="px-4">Status</th>
                    <th className="px-4">Catatan koreksi</th>
                    <th className="px-4">Aksi</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d8e2f2]">
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={mode === "members" ? 9 : 9}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Tidak ada data sesuai filter.
                  </td>
                </tr>
              ) : mode === "members" ? (
                report.members.slice(
                  (safePage - 1) * pageSize,
                  safePage * pageSize
                ).map((row) => (
                  <tr key={row.userId} className="h-12">
                    <td className="px-4 font-bold">{row.name}</td>
                    <td className="px-4">{row.memberCode ?? "—"}</td>
                    <td className="px-4">{row.requiredMeetings}</td>
                    <td className="px-4">{row.present}</td>
                    <td className="px-4">{row.late}</td>
                    <td className="px-4">{row.excused}</td>
                    <td className="px-4">{row.absent}</td>
                    <td className="px-4">{row.pendingReview}</td>
                    <td className="px-4">{row.attendanceRate.toFixed(2)}%</td>
                  </tr>
                ))
              ) : (
                report.attendance
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((row) => (
                    <tr key={`${row.meetingId}:${row.userId}`} className="h-12">
                      <td className="px-4 font-bold">{row.userName}</td>
                      <td className="px-4">{row.memberCode ?? "—"}</td>
                      <td className="px-4">{row.meetingTitle}</td>
                      <td className="px-4">
                        {formatShortDate(row.meetingStartsAt)}
                      </td>
                      <td className="px-4">
                        {row.checkedInAt ? formatTimeWib(row.checkedInAt) : "—"}
                      </td>
                      <td className="px-4">
                        {checkinMethodLabel(row.checkinMethod ?? null)}
                      </td>
                      <td className="px-4">
                        {row.status ? (
                          <StatusBadge tone={attendanceBadgeTone(row.status)}>
                            {attendanceStatusLabel(row.status, "admin")}
                          </StatusBadge>
                        ) : (
                          "Belum difinalisasi"
                        )}
                      </td>
                      <td className="px-4">{row.correctionNote ?? "—"}</td>
                      <td className="px-4">
                        {(() => {
                          const recordId = recordIdByKey.get(
                            `${row.meetingId}:${row.userId}`
                          );
                          if (!recordId) return "—";
                          return (
                            <Link
                              href={`/admin/records/${recordId}/correct`}
                              className="font-bold text-[#2052a0] hover:underline"
                            >
                              Koreksi →
                            </Link>
                          );
                        })()}
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[#d8e2f2] px-4 py-3 text-sm">
          <span>
            Halaman {safePage} dari {totalPages} · {filteredRows.length} baris
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function AdminRecordsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Rekap kehadiran
          </h1>
        </div>
      }
    >
      <AdminRecordsContent />
    </Suspense>
  );
}
