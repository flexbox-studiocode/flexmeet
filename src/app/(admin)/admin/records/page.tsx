"use client";

import React, { useMemo, useState } from "react";
import { Calendar, Download, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusBadge, attendanceBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  attendanceStatusLabel,
  checkinMethodLabel,
  formatShortDate,
  formatTimeWib,
} from "@/lib/format";
import type {
  AttendanceRecord,
  AttendanceStatus,
  Meeting,
  UserAccount,
} from "@/lib/types";

type Mode = "members" | "meetings";

interface Row {
  user: UserAccount;
  meeting: Meeting;
  record: AttendanceRecord | null;
}

function percent(numerator: number, denominator: number) {
  return denominator === 0 ? 0 : Math.round((numerator / denominator) * 10000) / 100;
}

function AdminRecordsContent() {
  const { state } = useFlexMeet();
  const [mode, setMode] = useState<Mode>("members");
  const [query, setQuery] = useState("");
  const [meetingFilter, setMeetingFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AttendanceStatus>("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const members = useMemo(
    () => state.users.filter((user) => user.role === "member"),
    [state.users]
  );
  const meetings = useMemo(
    () => state.meetings.filter((meeting) => meeting.status !== "cancelled"),
    [state.meetings]
  );
  const recordByKey = useMemo(
    () => new Map(state.attendanceRecords.map((record) => [`${record.meetingId}:${record.userId}`, record])),
    [state.attendanceRecords]
  );
  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);
  const meetingById = useMemo(() => new Map(meetings.map((meeting) => [meeting.id, meeting])), [meetings]);

  const qualifyingMeetings = useMemo(() => {
    const now = Date.now();
    return meetings.filter((meeting) => {
      const isDue = new Date(meeting.startsAt).getTime() <= now;
      const date = meeting.startsAt.slice(0, 10);
      return meeting.isRequired !== false && isDue && meeting.status === "completed" &&
        (!start || date >= start) && (!end || date <= end) &&
        (!meetingFilter || meeting.id === meetingFilter);
    });
  }, [meetings, start, end, meetingFilter]);

  const allRows = useMemo<Row[]>(() => {
    const rows: Row[] = [];
    for (const meeting of qualifyingMeetings) {
      for (const participantId of meeting.participantIds) {
        const user = memberById.get(participantId);
        if (!user || (accountFilter !== "all" && user.accountStatus !== accountFilter)) continue;
        const record = recordByKey.get(`${meeting.id}:${user.id}`) ?? null;
        if (mode === "meetings" && statusFilter !== "all" && record?.status !== statusFilter) continue;
        if (mode === "meetings" && !record && statusFilter !== "all") continue;
        if (query && !`${user.name} ${user.memberCode ?? ""} ${meeting.title}`.toLowerCase().includes(query.toLowerCase())) continue;
        rows.push({ user, meeting, record });
      }
    }
    return rows.sort((a, b) => a.user.name.localeCompare(b.user.name) || a.meeting.startsAt.localeCompare(b.meeting.startsAt));
  }, [qualifyingMeetings, memberById, recordByKey, accountFilter, mode, statusFilter, query]);

  const summary = useMemo(() => {
    const records = allRows.map((row) => row.record).filter((record): record is NonNullable<typeof record> => record !== null);
    const present = records.filter((record) => record.status === "present").length;
    const late = records.filter((record) => record.status === "late").length;
    const excused = records.filter((record) => record.status === "excused").length;
    const absent = records.filter((record) => record.status === "absent").length;
    const pending = records.filter((record) => record.status === "pending_review").length;
    const denominator = present + late + absent;
    return {
      totalMembers: members.filter((member) => accountFilter === "all" || member.accountStatus === accountFilter).length,
      meetings: qualifyingMeetings.length,
      present, late, excused, absent, pending,
      rate: percent(present + late, denominator),
    };
  }, [allRows, members, accountFilter, qualifyingMeetings.length]);

  const memberRows = useMemo(() => {
    const scoped = members
      .filter((member) => accountFilter === "all" || member.accountStatus === accountFilter)
      .filter((member) => !query || `${member.name} ${member.memberCode ?? ""}`.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name));
    return scoped.map((member) => {
      const rows = allRows.filter((row) => row.user.id === member.id);
      const statuses = rows.map((row) => row.record?.status ?? null);
      const present = statuses.filter((status) => status === "present").length;
      const late = statuses.filter((status) => status === "late").length;
      const excused = statuses.filter((status) => status === "excused").length;
      const absent = statuses.filter((status) => status === "absent").length;
      const pending = statuses.filter((status) => status === "pending_review").length;
      const denominator = present + late + absent;
      return { member, required: rows.length, present, late, excused, absent, pending, rate: percent(present + late, denominator) };
    });
  }, [members, accountFilter, query, allRows]);

  const filteredMeetingRows = mode === "members" ? memberRows : allRows;
  const totalPages = Math.max(1, Math.ceil(filteredMeetingRows.length / pageSize));
  const pageRows = filteredMeetingRows.slice((page - 1) * pageSize, page * pageSize);

  const setFilter = (setter: (value: string) => void, value: string) => {
    setter(value);
    setPage(1);
  };

  const exportReport = async () => {
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    if (meetingFilter) params.set("meetingId", meetingFilter);
    if (accountFilter !== "all") params.set("accountStatus", accountFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (query) params.set("q", query);
    const response = await fetch(`/api/admin/reports/attendance/export?${params}`, { credentials: "include" });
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
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">Rekap Kehadiran</h1>
          <p className="mt-1 text-[14px] text-[#4a5d7a]">Hanya pertemuan wajib yang sudah selesai masuk denominator. Izin disetujui dan tinjauan tertunda dikecualikan dari persentase.</p>
        </div>
        <button type="button" onClick={exportReport} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2052a0] px-4 text-sm font-bold text-white hover:bg-[#183a71]"><Download size={16} /> Ekspor Excel</button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {[["Anggota", summary.totalMembers], ["Pertemuan wajib", summary.meetings], ["Hadir", summary.present], ["Terlambat", summary.late], ["Izin", summary.excused], ["Tidak hadir", summary.absent], ["Kehadiran", `${summary.rate.toFixed(2)}%`]].map(([label, value]) => <Card key={String(label)} className="p-4"><p className="text-xs text-[#4a5d7a]">{label}</p><p className="mt-2 text-2xl font-bold text-[#162644]">{value}</p></Card>)}
      </div>

      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap gap-3">
          <label className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><input aria-label="Cari anggota atau pertemuan" placeholder="Cari nama, kode, pertemuan" value={query} onChange={(event) => setFilter(setQuery, event.target.value)} className="h-10 rounded-lg border border-[#d8e2f2] pl-9 pr-3 text-sm"/></label>
          <label className="flex items-center gap-2 text-sm"><Calendar size={16}/><input aria-label="Tanggal mulai" type="date" value={start} onChange={(event) => setFilter(setStart, event.target.value)} className="h-10 rounded-lg border border-[#d8e2f2] px-2"/><span>s/d</span><input aria-label="Tanggal akhir" type="date" value={end} onChange={(event) => setFilter(setEnd, event.target.value)} className="h-10 rounded-lg border border-[#d8e2f2] px-2"/></label>
          <select aria-label="Filter pertemuan" value={meetingFilter} onChange={(event) => setFilter(setMeetingFilter, event.target.value)} className="h-10 rounded-lg border border-[#d8e2f2] px-3 text-sm"><option value="">Semua pertemuan</option>{meetings.map((meeting) => <option key={meeting.id} value={meeting.id}>{meeting.title}</option>)}</select>
          <select aria-label="Filter status anggota" value={accountFilter} onChange={(event) => setFilter(setAccountFilter, event.target.value)} className="h-10 rounded-lg border border-[#d8e2f2] px-3 text-sm"><option value="all">Semua akun</option><option value="active">Aktif</option><option value="invited">Diundang</option><option value="suspended">Ditangguhkan</option><option value="archived">Diarsipkan</option></select>
          <select aria-label="Filter status kehadiran" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value as "all" | AttendanceStatus); setPage(1); }} className="h-10 rounded-lg border border-[#d8e2f2] px-3 text-sm"><option value="all">Semua status</option>{(["present", "late", "excused", "absent", "pending_review"] as AttendanceStatus[]).map((status) => <option key={status} value={status}>{attendanceStatusLabel(status, "admin")}</option>)}</select>
        </div>
        <div className="flex gap-2" role="tablist" aria-label="Tampilan rekap"><button type="button" role="tab" aria-selected={mode === "members"} onClick={() => { setMode("members"); setPage(1); }} className={`rounded-lg px-4 py-2 text-sm font-bold ${mode === "members" ? "bg-[#2052a0] text-white" : "bg-slate-100 text-slate-700"}`}>Per anggota</button><button type="button" role="tab" aria-selected={mode === "meetings"} onClick={() => { setMode("meetings"); setPage(1); }} className={`rounded-lg px-4 py-2 text-sm font-bold ${mode === "meetings" ? "bg-[#2052a0] text-white" : "bg-slate-100 text-slate-700"}`}>Per pertemuan</button></div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead><tr className="h-11 bg-[#e8eff9] text-xs font-bold text-[#4a5d7a]">{mode === "members" ? <><th className="px-4">Nama</th><th className="px-4">Kode</th><th className="px-4">Wajib</th><th className="px-4">Hadir</th><th className="px-4">Terlambat</th><th className="px-4">Izin</th><th className="px-4">Tidak hadir</th><th className="px-4">Tinjauan</th><th className="px-4">Persentase</th></> : <><th className="px-4">Nama</th><th className="px-4">Kode</th><th className="px-4">Pertemuan</th><th className="px-4">Tanggal</th><th className="px-4">Check-in</th><th className="px-4">Metode</th><th className="px-4">Status</th><th className="px-4">Catatan koreksi</th></>}</tr></thead>
          <tbody className="divide-y divide-[#d8e2f2]">{pageRows.length === 0 ? <tr><td colSpan={mode === "members" ? 9 : 8} className="px-4 py-8 text-center text-slate-500">Tidak ada data sesuai filter.</td></tr> : mode === "members" ? (pageRows as typeof memberRows).map(({ member, required, present, late, excused, absent, pending, rate }) => <tr key={member.id} className="h-12"><td className="px-4 font-bold">{member.name}</td><td className="px-4">{member.memberCode ?? "—"}</td><td className="px-4">{required}</td><td className="px-4">{present}</td><td className="px-4">{late}</td><td className="px-4">{excused}</td><td className="px-4">{absent}</td><td className="px-4">{pending}</td><td className="px-4">{rate.toFixed(2)}%</td></tr>) : (pageRows as Row[]).map(({ user, meeting, record }) => <tr key={`${meeting.id}:${user.id}`} className="h-12"><td className="px-4 font-bold">{user.name}</td><td className="px-4">{user.memberCode ?? "—"}</td><td className="px-4">{meeting.title}</td><td className="px-4">{formatShortDate(meeting.startsAt)}</td><td className="px-4">{record?.checkedInAt ? formatTimeWib(record.checkedInAt) : "—"}</td><td className="px-4">{checkinMethodLabel(record?.checkinMethod ?? null)}</td><td className="px-4">{record ? <StatusBadge tone={attendanceBadgeTone(record.status)}>{attendanceStatusLabel(record.status, "admin")}</StatusBadge> : "Belum difinalisasi"}</td><td className="px-4">{record?.adminNote ?? "—"}</td></tr>)}</tbody>
        </table></div>
        <div className="flex items-center justify-between border-t border-[#d8e2f2] px-4 py-3 text-sm"><span>Halaman {page} dari {totalPages} · {filteredMeetingRows.length} baris</span><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Sebelumnya</button><button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Berikutnya</button></div></div>
      </Card>
    </div>
  );
}

export default function AdminRecordsPage() {
  return <AdminRecordsContent />;
}
