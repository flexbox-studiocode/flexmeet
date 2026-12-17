"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Clock, Download, Search, SlidersHorizontal } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage, apiResponse, ApiError } from "@/lib/api/client";
import { isMockMode } from "@/lib/api/service";
import { buildAttendanceReport, isQualifyingMeeting, wibDate } from "@/lib/attendance-report";
import {
  accountStatusLabel,
  attendanceStatusLabel,
  checkinMethodLabel,
  formatShortDateYear,
  formatTimeWib,
} from "@/lib/format";
import type { AccountStatus, AttendanceStatus } from "@/lib/types";

const modes = { meetings: "Per pertemuan", members: "Per anggota", summary: "Ringkasan" };
type Mode = keyof typeof modes;
const statuses: AttendanceStatus[] = ["present", "late", "excused", "absent", "pending_review"];
const inputStyle =
  "min-w-0 w-full h-11 rounded-lg border border-fb-border bg-white px-3 text-sm text-fb-ink";
const pageSize = 25;

function AdminRecordsContent({ initialMeeting }: { initialMeeting: string }) {
  const { state, refresh } = useFlexMeet();
  const [mode, setMode] = useState<Mode>("meetings");
  const [query, setQuery] = useState("");
  const [meetingFilter, setMeetingFilter] = useState(initialMeeting);
  const [statusFilter, setStatusFilter] = useState<"all" | AttendanceStatus>("all");
  const [accountFilter, setAccountFilter] = useState<"all" | AccountStatus>("all");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const filterCount = [start, end, statusFilter !== "all", accountFilter !== "all"].filter(
    Boolean,
  ).length;
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const now = useMemo(
    () => (state.serverNow ? new Date(state.serverNow) : new Date()),
    [state.serverNow],
  );
  const meetings = useMemo(
    () =>
      state.meetings
        .filter((meeting) => isQualifyingMeeting(meeting, now))
        .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt)),
    [state.meetings, now],
  );

  const recordIds = useMemo(
    () =>
      new Map(
        state.attendanceRecords.map((record) => [`${record.meetingId}:${record.userId}`, record.id]),
      ),
    [state.attendanceRecords],
  );

  const params = useMemo(
    () => ({
      start: start || undefined,
      end: end || undefined,
      meetingId: meetingFilter || undefined,
      status: statusFilter,
      accountStatus: accountFilter,
      q: query.trim() || undefined,
    }),
    [start, end, meetingFilter, statusFilter, accountFilter, query],
  );
  const report = useMemo(
    () =>
      buildAttendanceReport(
        {
          members: state.users,
          meetings: state.meetings,
          records: state.attendanceRecords,
        },
        params,
        now,
      ),
    [state.users, state.meetings, state.attendanceRecords, params, now],
  );
  const { summary } = report;
  const total =
    mode === "members"
      ? report.members.length
      : mode === "meetings"
        ? report.attendance.length
        : report.meetingStats.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;
  const invalidDates = Boolean(start && end && start > end);
  const unavailable = meetingFilter && !meetings.some((m) => m.id === meetingFilter);
  const filtered =
    query || meetingFilter || start || end || statusFilter !== "all" || accountFilter !== "all";

  function setFilter<T>(setter: (value: T) => void, value: T) {
    setter(value);
    setPage(1);
    setError("");
  }

  function resetFilters() {
    setQuery("");
    setMeetingFilter("");
    setStart("");
    setEnd("");
    setStatusFilter("all");
    setAccountFilter("all");
    setPage(1);
    setError("");
  }

  async function exportReport() {
    if (isMockMode) {
      setError("Ekspor Excel tersedia saat terhubung ke database FlexMeet.");
      return;
    }
    setError("");
    setExporting(true);
    try {
      await refresh();
      const search = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value) search.set(key, value);
      }
      const response = await apiResponse(`/admin/reports/attendance/export?${search}`);
      if (!response.headers.get("content-type")?.includes("spreadsheetml.sheet")) {
        throw new Error("Invalid workbook");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `flexbox-rekap-kehadiran-${wibDate(now.toISOString())}.xlsx`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? apiErrorMessage(err)
          : "Gagal mengunduh rekap. Periksa koneksi dan coba lagi.",
      );
    } finally {
      setExporting(false);
    }
  }

  const headers =
    mode === "meetings"
      ? ["Nama", "Pertemuan", "Status", "Check-in", "Catatan", "Aksi"]
      : [
          mode === "members" ? "Nama" : "Pertemuan",
          mode === "members" ? "Wajib" : "Peserta",
          "Hadir",
          "Terlambat",
          "Izin",
          "Tidak hadir",
          "Tinjauan",
          "Belum final",
          "Persentase",
        ];

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold leading-tight tracking-tight text-fb-ink">
            Rekap kehadiran
          </h1>
          <p className="mt-1 text-sm text-fb-ink-secondary">
            Pertemuan wajib yang sudah selesai.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={
              meetingFilter
                ? `/admin/records/logs?meetingId=${encodeURIComponent(meetingFilter)}`
                : "/admin/records/logs"
            }
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-fb-border bg-white px-3 text-sm font-semibold hover:bg-fb-bg"
          >
            <Clock size={16} /> Log koreksi
          </Link>
          <Button
            onClick={exportReport}
            leftIcon={<Download size={16} />}
            disabled={exporting || invalidDates || !summary.qualifyingMeetings}
          >
            {exporting ? "Menyiapkan…" : "Ekspor Excel"}
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <section
        aria-label="Ringkasan rekap"
        className="grid grid-cols-4 gap-x-2 gap-y-3 border-y border-fb-border py-4 xl:grid-cols-8"
      >
        {[
          ["Kehadiran", `${summary.attendanceRate.toFixed(2)}%`],
          ["Pertemuan wajib", summary.qualifyingMeetings],
          ["Anggota", summary.totalMembers],
          ["Hadir", summary.present],
          ["Terlambat", summary.late],
          ["Izin", summary.excused],
          ["Tidak hadir", summary.absent],
          ["Tinjauan", summary.pendingReview],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col justify-between">
            <p className="text-xs font-medium text-fb-ink-secondary">{label}</p>
            <p
              className={`mt-1 text-[16px] sm:text-xl font-bold tabular-nums ${label === "Kehadiran" ? "text-fb-blue" : "text-fb-ink"}`}
            >
              {value}
            </p>
          </div>
        ))}
      </section>

      <Card className="min-w-0 overflow-hidden">
        <div className="space-y-3 p-3 sm:p-5">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 max-[380px]:grid-cols-1 lg:grid-cols-[1fr_1fr_auto]">
            <label className="relative col-span-full min-w-0 lg:col-span-1">
              <Search size={17} className="absolute left-3 top-3.5 text-fb-ink-secondary" />
              <input
                aria-label="Cari anggota atau pertemuan"
                placeholder="Cari nama atau rapat"
                type="search"
                value={query}
                maxLength={200}
                onChange={(e) => setFilter(setQuery, e.target.value)}
                className={`${inputStyle} pl-10`}
              />
            </label>
            <select
              aria-label="Filter pertemuan"
              value={meetingFilter}
              onChange={(e) => setFilter(setMeetingFilter, e.target.value)}
              className={inputStyle}
            >
              <option value="">Semua pertemuan</option>
              {unavailable && <option value={meetingFilter}>Pertemuan di luar rekap</option>}
              {meetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} · {formatShortDateYear(m.startsAt)} · {formatTimeWib(m.startsAt)}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls="extra-filters"
              className="action-alt"
              onClick={() => setExpanded(!expanded)}
            >
              <SlidersHorizontal size={16} />
              Filter{filterCount > 0 && ` (${filterCount})`}
            </button>
          </div>
          <div
            id="extra-filters"
            hidden={!expanded}
            className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:grid-cols-4"
          >
            <label className="min-w-0 text-xs font-medium text-fb-ink-secondary">
              Tanggal mulai
              <input
                type="date"
                max={end || undefined}
                value={start}
                onChange={(e) => setFilter(setStart, e.target.value)}
                className={`${inputStyle} mt-1`}
              />
            </label>
            <label className="min-w-0 text-xs font-medium text-fb-ink-secondary">
              Tanggal akhir
              <input
                type="date"
                min={start || undefined}
                value={end}
                onChange={(e) => setFilter(setEnd, e.target.value)}
                className={`${inputStyle} mt-1`}
              />
            </label>
            <label className="min-w-0 text-xs font-medium text-fb-ink-secondary">
              Status anggota
              <select
                aria-label="Filter status anggota"
                value={accountFilter}
                onChange={(e) => setFilter(setAccountFilter, e.target.value as typeof accountFilter)}
                className={`${inputStyle} mt-1`}
              >
                <option value="all">Semua akun</option>
                <option value="active">Aktif</option>
                <option value="invited">Diundang</option>
                <option value="suspended">Ditangguhkan</option>
                <option value="archived">Diarsipkan</option>
              </select>
            </label>
            <label className="min-w-0 text-xs font-medium text-fb-ink-secondary">
              Status kehadiran
              <select
                aria-label="Filter status kehadiran"
                value={statusFilter}
                onChange={(e) => setFilter(setStatusFilter, e.target.value as typeof statusFilter)}
                className={`${inputStyle} mt-1`}
              >
                <option value="all">Semua status</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {attendanceStatusLabel(status, "admin")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!expanded && filterCount > 0 && (
            <p className="text-sm font-medium text-fb-blue">
              {[
                start && `Dari ${start}`,
                end && `Sampai ${end}`,
                statusFilter !== "all" && attendanceStatusLabel(statusFilter, "admin"),
                accountFilter !== "all" && accountStatusLabel(accountFilter),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          {invalidDates && (
            <p role="alert" className="text-sm text-red-800">
              Tanggal akhir tidak boleh sebelum tanggal mulai.
            </p>
          )}
          {unavailable && (
            <p role="status" className="text-sm text-fb-ink-secondary">
              Pertemuan belum selesai, opsional, dibatalkan, atau tidak ditemukan.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex max-w-full gap-2 sm:gap-5" role="tablist" aria-label="Tampilan rekap">
              {(Object.keys(modes) as Mode[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`tab-${key}`}
                  aria-selected={mode === key}
                  aria-controls="report-table"
                  tabIndex={key === mode ? 0 : -1}
                  onKeyDown={(event) => {
                    const tabs = Object.keys(modes) as Mode[];
                    const index = tabs.indexOf(key);
                    const next = {
                      ArrowLeft: (index + tabs.length - 1) % tabs.length,
                      ArrowRight: (index + 1) % tabs.length,
                      Home: 0,
                      End: tabs.length - 1,
                    }[event.key];
                    if (next === undefined) return;
                    event.preventDefault();
                    setFilter(setMode, tabs[next]);
                    document.getElementById("tab-" + tabs[next])?.focus();
                  }}
                  onClick={() => setFilter(setMode, key)}
                  className={`min-h-11 border-b-2 text-xs sm:text-sm font-semibold ${mode === key ? "border-fb-blue text-fb-blue" : "border-transparent text-fb-ink-secondary hover:text-fb-ink"}`}
                >
                  {modes[key]}
                </button>
              ))}
            </div>
            {filtered && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 text-sm font-semibold text-fb-blue hover:underline"
              >
                Hapus filter
              </button>
            )}
          </div>
        </div>
        <div
          role="tabpanel"
          id="report-table"
          aria-labelledby={`tab-${mode}`}
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table
            className={`recap-table w-full border-collapse text-left text-sm ${mode === "meetings" ? "recap-detail" : "recap-stats"}`}
          >
            <thead>
              <tr className="bg-fb-slate-soft text-xs text-fb-ink-secondary">
                {headers.map((header) => (
                  <th key={header} scope="col" className="whitespace-nowrap px-3 py-3">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-fb-border [&_td]:px-3 [&_td]:py-2 [&_tr:hover]:bg-fb-bg">
              {!total ? (
                <tr>
                  <td colSpan={headers.length} className="text-center text-fb-ink-secondary">
                    {filtered ? "Tidak ada data sesuai filter." : "Belum ada data untuk ditampilkan."}
                  </td>
                </tr>
              ) : mode === "meetings" ? (
                report.attendance.slice(offset, offset + pageSize).map((row) => {
                  const key = `${row.meetingId}:${row.userId}`;
                  const recordId = recordIds.get(key);
                  return (
                    <tr key={key}>
                      <td className="min-w-40">
                        <strong>{row.userName}</strong>
                        <p className="text-xs text-fb-ink-secondary">{row.memberCode}</p>
                      </td>
                      <td className="min-w-48">
                        <span className="break-words">{row.meetingTitle}</span>
                        <p className="text-xs text-fb-ink-secondary">
                          {formatShortDateYear(row.meetingStartsAt)} ·{" "}
                          {formatTimeWib(row.meetingStartsAt)}
                        </p>
                      </td>
                      <td>
                        {row.status ? (
                          <StatusBadge minWidth={false} tone={attendanceBadgeTone(row.status)}>
                            {attendanceStatusLabel(row.status, "admin")}
                          </StatusBadge>
                        ) : (
                          "Belum difinalisasi"
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        {row.checkedInAt ? formatTimeWib(row.checkedInAt) : "—"}
                        {row.checkinMethod && (
                          <p className="text-xs text-fb-ink-secondary">
                            {checkinMethodLabel(row.checkinMethod)}
                          </p>
                        )}
                      </td>
                      <td
                        className="min-w-24 max-w-60 break-words text-xs text-fb-ink-secondary"
                        data-empty={!row.correctionNote}
                      >
                        {row.correctionNote || "—"}
                      </td>
                      <td data-empty={!recordId}>
                        {recordId ? (
                          <Link
                            href={`/admin/records/${recordId}/correct`}
                            className="inline-block whitespace-nowrap py-3 font-semibold text-fb-blue hover:underline"
                          >
                            Koreksi →
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                (mode === "members" ? report.members : report.meetingStats)
                  .slice(offset, offset + pageSize)
                  .map((row) => (
                    <tr key={"userId" in row ? row.userId : row.meetingId}>
                      <td className="min-w-48">
                        {"userId" in row ? (
                          <>
                            <strong>{row.name}</strong>
                            <p className="text-xs text-fb-ink-secondary">{row.memberCode}</p>
                          </>
                        ) : (
                          <button
                            className="text-left font-semibold text-fb-blue hover:underline"
                            onClick={() => {
                              setMeetingFilter(row.meetingId);
                              setFilter(setMode, "meetings");
                            }}
                          >
                            {row.meetingTitle}
                            <span className="block text-xs font-normal text-fb-ink-secondary">
                              {formatShortDateYear(row.meetingStartsAt)} ·{" "}
                              {formatTimeWib(row.meetingStartsAt)}
                            </span>
                          </button>
                        )}
                      </td>
                      {[
                        "requiredMeetings" in row ? row.requiredMeetings : row.participants,
                        row.present,
                        row.late,
                        row.excused,
                        row.absent,
                        row.pendingReview,
                        "openMeetings" in row ? row.openMeetings : row.unfinalized,
                        `${row.attendanceRate.toFixed(2)}%`,
                      ].map((value, i) => (
                        <td key={headers[i + 1]} className="last:font-bold">
                          <span className="recap-key" aria-hidden>
                            {headers[i + 1]}
                          </span>
                          {value}
                        </td>
                      ))}
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-3 text-xs text-fb-ink-secondary">
          {statusFilter === "all"
            ? "Persentase menghitung hadir dan terlambat. Izin, tinjauan, dan data yang belum final dikecualikan."
            : "Persentase hanya mencakup status yang dipilih. Kolom wajib tetap menunjukkan seluruh kewajiban sesuai periode."}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-fb-border px-4 py-3 text-sm">
          <span aria-live="polite" className="text-fb-ink-secondary">
            Halaman {safePage} dari {totalPages} · {total} baris
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              aria-label="Sebelumnya"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
            >
              <ChevronLeft size={16} />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-label="Berikutnya"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

function RecordsWithParams() {
  const initialMeeting = useSearchParams().get("meetingId") ?? "";
  return <AdminRecordsContent key={initialMeeting} initialMeeting={initialMeeting} />;
}

export default function AdminRecordsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
        </div>
      }
    >
      <RecordsWithParams />
    </Suspense>
  );
}
