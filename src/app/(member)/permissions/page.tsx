"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Calendar, FileText, Plus } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Card } from "@/components/ui/Card";
import { StatusBadge, leaveBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { formatScheduleInline, leaveStatusLabel } from "@/lib/format";

export default function MemberPermissionsPage() {
  const { state, currentUser } = useFlexMeet();

  const member =
    currentUser?.role === "member"
      ? currentUser
      : state.users.find((u) => u.id === "usr-nara") || state.users[1];

  const requests = useMemo(() => {
    const meetingMap = new Map(state.meetings.map((m) => [m.id, m]));
    return state.leaveRequests
      .filter((lr) => lr.userId === member.id)
      .map((lr) => ({ request: lr, meeting: meetingMap.get(lr.meetingId) }))
      .filter(
        (item): item is { request: typeof item.request; meeting: NonNullable<typeof item.meeting> } =>
          Boolean(item.meeting)
      )
      .sort(
        (a, b) =>
          new Date(b.request.createdAt).getTime() -
          new Date(a.request.createdAt).getTime()
      );
  }, [state.leaveRequests, state.meetings, member.id]);

  const latestDecided =
    requests.find(
      (r) =>
        r.request.status === "approved" || r.request.status === "rejected"
    ) || requests[0];

  return (
    <div>
      <MemberHeader title="Izin & riwayat" backHref="/dashboard" />

      <main className="px-5 pt-6">
        <h2 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          Pengajuan izin
        </h2>
        <p className="mt-1.5 text-[14px] text-[#4a5d7a]">
          Cek perkembangan pengajuan kamu.
        </p>

        <div className="mt-5">
          <Link
            href="/permissions/new"
            className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] bg-[#183a71] px-4 text-[14px] font-bold text-white transition-colors hover:bg-[#122d59]"
          >
            <Plus className="absolute left-4 h-[16px] w-[16px]" strokeWidth={2.2} />
            <span>Ajukan izin</span>
          </Link>
        </div>

        <div className="mt-5 space-y-3">
          {requests.length === 0 ? (
            <Card className="p-6 text-center text-[13.5px] text-[#4a5d7a]">
              Belum ada pengajuan izin yang dikirim.
            </Card>
          ) : (
            requests.map(({ request, meeting }) => (
              <Link
                key={request.id}
                href={`/permissions/${request.id}`}
                className="block group"
              >
                <Card className="flex items-center justify-between gap-3 px-3.5 py-3.5 transition-colors group-hover:border-[#2052a0]/40">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-[#e8eff9] text-[#4a5d7a]">
                      <Calendar className="h-[16px] w-[16px]" strokeWidth={1.9} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold text-[#162644]">
                        {meeting.title}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                        {formatScheduleInline(meeting.startsAt)}
                      </p>
                    </div>
                  </div>
                  <StatusBadge tone={leaveBadgeTone(request.status)}>
                    {leaveStatusLabel(request.status)}
                  </StatusBadge>
                </Card>
              </Link>
            ))
          )}
        </div>

        {latestDecided && (
          <div className="mt-5">
            <Link
              href={`/permissions/${latestDecided.request.id}`}
              className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] border border-[#d8e2f2] bg-white px-4 text-[14px] font-bold text-[#162644] transition-colors hover:bg-[#f7faff]"
            >
              <FileText
                className="absolute left-4 h-[15px] w-[15px] text-[#162644]"
                strokeWidth={1.9}
              />
              <span>Lihat detail keputusan</span>
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
