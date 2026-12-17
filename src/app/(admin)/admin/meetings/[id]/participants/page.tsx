"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatusBadge, accountBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { apiErrorMessage } from "@/lib/api/client";
import { accountStatusLabel } from "@/lib/format";

export default function AdminMeetingParticipantsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { state, updateMeetingParticipants, showToast } = useFlexMeet();

  const meeting = state.meetings.find((m) => m.id === params.id);

  const members = useMemo(
    () => state.users.filter((u) => u.role === "member"),
    [state.users]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(
    () => meeting?.participantIds || []
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (meeting) {
      setSelectedIds(meeting.participantIds);
    }
  }, [meeting?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const locked = meeting?.status === "completed" || meeting?.status === "cancelled" ||
    state.attendanceSessions.some(s => s.meetingId === params.id && s.status === "closed");
  const protectedIds = new Set([...state.leaveRequests, ...state.attendanceRecords]
    .filter(r => r.meetingId === params.id).map(r => r.userId));

  const toggleMember = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const handleSave = async () => {
    if (!meeting || saving) return;
    setSaving(true);
    try {
      await updateMeetingParticipants(meeting.id, selectedIds);
      showToast(
        "Daftar peserta disimpan",
        `${selectedIds.length} peserta untuk ${meeting.title}.`
      );
      router.push("/admin/meetings");
    } catch (err) {
      showToast("Gagal menyimpan peserta", apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!meeting) {
    return (
      <Card className="space-y-4 p-6 text-center text-[14px] text-[#4a5d7a]">
        <p>Pertemuan tidak ditemukan.</p>
        <div>
          <Link
            href="/admin/meetings"
            className="inline-flex h-[40px] items-center justify-center rounded-[8px] border border-[#d8e2f2] px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f3f6fc]"
          >
            Kembali ke jadwal
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Daftar peserta
          </h1>
          <p className="mt-1 text-[14px] text-[#4a5d7a]">
            {meeting.title} · {locked ? "Daftar peserta terkunci." : "Peserta dengan catatan izin atau kehadiran tetap disertakan."}
          </p>
        </div>

        <Button
          onClick={handleSave}
          disabled={saving || locked || !selectedIds.length}
          className="self-start sm:self-auto"
        >
          {saving ? "Menyimpan..." : "Simpan peserta"}
        </Button>
      </div>

      <div>
        <Link
          href="/admin/meetings"
          className="inline-flex h-[40px] items-center gap-2 rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[13px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
        >
          <ArrowLeft className="h-[15px] w-[15px]" strokeWidth={2} />
          <span>Kembali ke jadwal</span>
        </Link>
      </div>

      <Card className="overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-[18px] font-bold text-[#162644]">
            {selectedIds.length} dari {members.length} anggota dipilih
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead>
              <tr className="h-[41px] bg-[#e8eff9] text-[12px] font-bold text-[#4a5d7a]">
                <th className="px-6 font-bold">Nama anggota</th>
                <th className="px-4 font-bold">Kode</th>
                <th className="px-4 font-bold">Akun</th>
                <th className="px-6 font-bold">Keikutsertaan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d8e2f2] text-[13.5px]">
              {members.map((member) => {
                const included = selectedIds.includes(member.id);
                return (
                  <tr
                    key={member.id}
                    className="h-[60px] bg-white transition-colors hover:bg-[#f8fbff]"
                  >
                    <td className="px-6 font-bold text-[#162644]">
                      {member.name}
                    </td>
                    <td className="px-4 text-[#4a5d7a]">
                      {member.memberCode || "—"}
                    </td>
                    <td className="px-4">
                      <StatusBadge tone={accountBadgeTone(member.accountStatus)}>
                        {accountStatusLabel(member.accountStatus)}
                      </StatusBadge>
                    </td>
                    <td className="px-6">
                      <button
                        type="button"
                        onClick={() => toggleMember(member.id)}
                        aria-pressed={included}
                        disabled={locked || saving || (included ? protectedIds.has(member.id) : member.accountStatus !== "active")}
                        className={`inline-flex min-h-10 disabled:opacity-60 min-w-[103px] items-center justify-center rounded-[5px] px-3 text-[11px] font-bold transition-colors cursor-pointer ${
                          included
                            ? "bg-[#deebff] text-[#2052a0] hover:bg-[#cde0ff]"
                            : "bg-[#e8eff9] text-[#4a5d7a] hover:bg-[#dce7f7]"
                        }`}
                      >
                        {included ? "Disertakan" : "Dikecualikan"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="text-[12.5px] text-[#4a5d7a]">
        Perubahan peserta berlaku untuk pertemuan ini.
      </p>
    </div>
  );
}
