"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Presentation, ScanLine, Users, Ban, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { formatFullDayDate, formatScheduleInline, formatTimeRangeWib, meetingStatusLabel } from "@/lib/format";
import { apiErrorMessage } from "@/lib/api/client";
import type { Meeting } from "@/lib/types";

type PendingAction = { kind: "delete" | "cancel"; meeting: Meeting } | null;

export default function AdminMeetingsPage() {
  const { state, deleteMeeting, cancelMeeting, showToast } = useFlexMeet();
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "recurring">("all");
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [blockedSession, setBlockedSession] = useState<Meeting | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const sessionByMeeting = useMemo(() => new Map(state.attendanceSessions.map((s) => [s.meetingId, s])), [state.attendanceSessions]);
  const recordCountByMeeting = useMemo(() => {
    const counts = new Map<string, number>();
    for (const record of state.attendanceRecords) counts.set(record.meetingId, (counts.get(record.meetingId) ?? 0) + 1);
    return counts;
  }, [state.attendanceRecords]);
  const meetings = useMemo(() => [...state.meetings.filter((m) => filter === "recurring" ? m.seriesId !== null : true)].sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime()), [state.meetings, filter]);
  const scheduledMeeting = state.meetings.find((m) => m.status === "scheduled") || state.meetings[0];

  const confirmAction = async () => {
    if (!pendingAction || busyId) return;
    const { meeting, kind } = pendingAction;
    setBusyId(meeting.id);
    try {
      if (kind === "delete") {
        await deleteMeeting(meeting.id);
        showToast("Pertemuan dihapus", meeting.title);
      } else {
        await cancelMeeting(meeting.id);
        showToast("Pertemuan dibatalkan", meeting.title);
      }
      setPendingAction(null);
    } catch (err) {
      const message = apiErrorMessage(err);
      // Server refuses hard delete while a session is open (409). Close the
      // delete dialog and present the message with a route to session control.
      if (kind === "delete" && /tutup sesi absensi/i.test(message)) {
        setPendingAction(null);
        setBlockedSession(meeting);
        return;
      }
      showToast(kind === "delete" ? "Gagal menghapus" : "Gagal membatalkan", message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">Pertemuan</h1><p className="mt-1 text-[14px] text-[#4a5d7a]">Kelola jadwal satu kali, seri berulang, dan daftar peserta.</p></div><Link href="/admin/meetings/new" className="inline-flex h-[44px] items-center justify-center gap-2 self-start rounded-[8px] bg-[#183a71] px-5 text-[14px] font-bold text-white transition-colors hover:bg-[#122d59] sm:self-auto"><Plus className="h-[16px] w-[16px]" strokeWidth={2.2} /><span>Buat pertemuan</span></Link></div>
      <div className="flex flex-wrap items-center gap-2.5">
        {(["all", "recurring"] as const).map((value) => <button key={value} type="button" onClick={() => setFilter(value)} className={`inline-flex h-[40px] items-center justify-center rounded-[8px] px-4 text-[13px] font-bold transition-colors cursor-pointer ${filter === value ? "bg-[#183a71] text-white" : "border border-[#d8e2f2] bg-white text-[#162644] hover:bg-[#f7faff]"}`}>{value === "all" ? "Semua jadwal" : "Seri berulang"}</button>)}
        {scheduledMeeting && <><Link href={`/admin/meetings/${scheduledMeeting.id}/participants`} className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"><Users className="h-[15px] w-[15px]" /><span>Daftar peserta</span></Link><Link href={`/admin/attendance/open?meetingId=${scheduledMeeting.id}`} className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"><ScanLine className="h-[15px] w-[15px]" /><span>Atur absensi</span></Link></>}
      </div>
      <Card className="overflow-hidden"><div className="px-6 py-4"><h2 className="text-[18px] font-bold text-[#162644]">Daftar pertemuan</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[820px] border-collapse text-left"><thead><tr className="h-[41px] bg-[#e8eff9] text-[12px] font-bold text-[#4a5d7a]"><th className="px-6 font-bold">Pertemuan</th><th className="px-4 font-bold">Jadwal</th><th className="px-4 font-bold">Pengulangan</th><th className="px-4 font-bold">Peserta</th><th className="px-4 font-bold">Status</th><th className="px-6 font-bold">Aksi</th></tr></thead><tbody className="divide-y divide-[#d8e2f2] text-[13.5px]">
        {meetings.length === 0 ? <tr><td colSpan={6} className="px-6 py-8 text-center text-[#4a5d7a]">Belum ada jadwal pertemuan pada filter ini.</td></tr> : meetings.map((meeting) => {
          const statusLabel = meetingStatusLabel(meeting.status, sessionByMeeting.get(meeting.id)?.status);
          const isOpen = statusLabel === "Dibuka"; const isDone = statusLabel === "Selesai"; const isCancelled = statusLabel === "Dibatalkan"; const hasHistory = (recordCountByMeeting.get(meeting.id) ?? 0) > 0; const rowBusy = busyId === meeting.id;
          return <tr key={meeting.id} className="h-[64px] bg-white transition-colors hover:bg-[#f8fbff]"><td className="px-6 font-bold text-[#162644]">{meeting.title}</td><td className="px-4 text-[#4a5d7a]">{formatScheduleInline(meeting.startsAt)}</td><td className="px-4 text-[#162644]">{meeting.recurrenceLabel}</td><td className="px-4 text-[#162644]">{meeting.participantIds.length}</td><td className="px-4"><StatusBadge tone={isOpen ? "blue" : "neutral"}>{statusLabel}</StatusBadge></td><td className="px-6"><div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-bold">{isOpen && <Link href={`/admin/attendance?meetingId=${meeting.id}`} className="text-[#2052a0] hover:underline">Kelola</Link>}{!isCancelled && <Link href={`/admin/meetings/${meeting.id}/presentation`} className="inline-flex items-center gap-1 text-[#2052a0] hover:underline"><Presentation className="h-3.5 w-3.5" />Presentasi QR</Link>}{isDone && <Link href={`/admin/records?meetingId=${meeting.id}`} className="text-[#2052a0] hover:underline">Rekap</Link>}{!isDone && !isCancelled && !hasHistory && <button type="button" disabled={rowBusy} onClick={() => setPendingAction({ kind: "delete", meeting })} className="inline-flex items-center gap-1 text-red-600 hover:underline disabled:opacity-50 cursor-pointer"><Trash2 className="h-3.5 w-3.5" />Hapus</button>}{!isDone && !isCancelled && hasHistory && <button type="button" disabled={rowBusy} onClick={() => setPendingAction({ kind: "cancel", meeting })} className="inline-flex items-center gap-1 text-[#a15a00] hover:underline disabled:opacity-50 cursor-pointer"><Ban className="h-3.5 w-3.5" />Batalkan</button>}</div></td></tr>;
        })}</tbody></table></div></Card>
      {pendingAction && <ConfirmDialog open action={pendingAction.kind} title={pendingAction.kind === "delete" ? "Hapus pertemuan?" : "Batalkan pertemuan?"} description={pendingAction.kind === "delete" ? "Pertemuan akan dihapus secara permanen." : "Pertemuan akan dibatalkan dan QR yang masih aktif akan dicabut."} detail={<><strong>{pendingAction.meeting.title}</strong><br />{formatFullDayDate(pendingAction.meeting.startsAt)} · {formatTimeRangeWib(pendingAction.meeting.startsAt, pendingAction.meeting.endsAt)}</>} consequence={pendingAction.kind === "delete" ? "Hard delete hanya berlaku jika tidak ada riwayat kehadiran. Pertemuan bersejarah harus dibatalkan agar data tetap aman." : "Riwayat kehadiran tetap tersimpan dan tidak dapat digunakan untuk check-in baru."} loading={busyId === pendingAction.meeting.id} onClose={() => !busyId && setPendingAction(null)} onConfirm={confirmAction} />}
      {blockedSession && <ConfirmDialog open action="important" title="Sesi absensi masih dibuka" description="Tutup sesi absensi terlebih dahulu sebelum menghapus pertemuan." detail={<><strong>{blockedSession.title}</strong><br />{formatFullDayDate(blockedSession.startsAt)} · {formatTimeRangeWib(blockedSession.startsAt, blockedSession.endsAt)}</>} consequence="Setelah sesi ditutup, hapus permanen tetap hanya bisa dilakukan bila belum ada riwayat kehadiran." confirmLabel="Buka kontrol absensi" onClose={() => setBlockedSession(null)} onConfirm={() => router.push(`/admin/attendance?meetingId=${blockedSession.id}`)} />}
    </div>
  );
}
