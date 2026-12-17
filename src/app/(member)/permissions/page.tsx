"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Calendar, FileText, Plus } from "lucide-react";
import { MemberHeader } from "@/components/layout/MemberShell";
import { Card } from "@/components/ui/Card";
import { StatusBadge, leaveBadgeTone } from "@/components/ui/StatusBadge";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { formatScheduleInline, leaveStatusLabel } from "@/lib/format";

/**
 * Member leave history. Both request types are listed:
 *  - `meeting` requests point at a single meeting;
 *  - `period` requests carry a start/end date range and have no meeting.
 * Previously the list dropped every row without a resolvable meeting, which
 * erased period (and any orphaned) leave history.
 */
export default function MemberPermissionsPage() {
  const { state, currentUser } = useFlexMeet();

  const memberId = currentUser?.id ?? null;

  const requests = useMemo(() => {
    if (!memberId) return [];
    const meetingMap = new Map(state.meetings.map((m) => [m.id, m]));
    return state.leaveRequests
      .filter((lr) => lr.userId === memberId)
      .map((lr) => ({
        request: lr,
        meeting: lr.meetingId ? meetingMap.get(lr.meetingId) : undefined,
      }))
      .sort(
        (a, b) =>
          new Date(b.request.createdAt).getTime() -
          new Date(a.request.createdAt).getTime()
      );
  }, [state.leaveRequests, state.meetings, memberId]);

  const latestDecided =
    requests.find(
      (r) =>
        r.request.status === "approved" || r.request.status === "rejected"
    ) || requests[0];

  return (
    <div>
      <MemberHeader title="Izin & riwayat" backHref="/dashboard" />

      <main className="px-5 pt-6">
        <div className="mx-auto max-w-2xl">
          <h1 className="text-[29px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            Pengajuan izin
          </h1>
          <p className="mt-1.5 text-[14px] text-fb-ink-secondary">
            Cek perkembangan pengajuan kamu.
          </p>

          <div className="mt-5">
            <Link
              href="/permissions/new"
              className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] bg-fb-navy px-4 text-[14px] font-bold text-white transition-colors hover:bg-fb-navy-hover"
            >
              <Plus className="absolute left-4 h-[16px] w-[16px]" strokeWidth={2.2} />
              <span>Ajukan izin</span>
            </Link>
          </div>

          <div className="mt-5 space-y-3">
            {requests.length === 0 ? (
              <Card className="p-6 text-center text-[13.5px] text-fb-ink-secondary">
                Belum ada pengajuan izin yang dikirim.
              </Card>
            ) : (
              requests.map(({ request, meeting }) => {
                const isPeriod = request.requestType === "period";
                const periodLabel =
                  request.startDate && request.endDate
                    ? request.startDate === request.endDate
                      ? request.startDate
                      : `${request.startDate} – ${request.endDate}`
                    : "Rentang tanggal";
                return (
                  <Link
                    key={request.id}
                    href={`/permissions/${request.id}`}
                    className="block group"
                  >
                    <Card className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors group-hover:border-fb-blue/40">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-[39px] w-[39px] shrink-0 items-center justify-center rounded-[8px] bg-fb-slate-soft text-fb-ink-secondary">
                          <Calendar className="h-[16px] w-[16px]" strokeWidth={1.9} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-bold text-fb-ink">
                            {isPeriod
                              ? `Izin periode · ${periodLabel}`
                              : meeting?.title || "Pertemuan FlexBox"}
                          </p>
                          <p className="mt-0.5 text-[12px] text-fb-ink-secondary">
                            {isPeriod
                              ? request.reason
                              : meeting
                                ? formatScheduleInline(meeting.startsAt)
                                : request.reason}
                          </p>
                        </div>
                      </div>
                      <StatusBadge tone={leaveBadgeTone(request.status)}>
                        {leaveStatusLabel(request.status)}
                      </StatusBadge>
                    </Card>
                  </Link>
                );
              })
            )}
          </div>

          {latestDecided && (
            <div className="mt-5">
              <Link
                href={`/permissions/${latestDecided.request.id}`}
                className="relative flex h-[46px] w-full items-center justify-center rounded-[8px] border border-fb-border bg-white px-4 text-[14px] font-bold text-fb-ink transition-colors hover:bg-fb-slate-muted"
              >
                <FileText
                  className="absolute left-4 h-[15px] w-[15px] text-fb-ink"
                  strokeWidth={1.9}
                />
                <span>Lihat detail keputusan</span>
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
