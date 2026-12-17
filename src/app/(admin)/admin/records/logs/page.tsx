"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useFlexMeet } from "@/context/FlexMeetContext";
import {
  attendanceStatusLabel,
  formatLongDate,
  formatShortDateYear,
  formatTimeWib,
} from "@/lib/format";

function AdminCorrectionLogsContent() {
  const searchParams = useSearchParams();
  const meetingId = searchParams.get("meetingId");
  const { state } = useFlexMeet();

  const meeting = meetingId
    ? state.meetings.find((m) => m.id === meetingId)
    : undefined;

  const logs = useMemo(() => {
    const correctionLogs = state.auditLogs.filter(
      (l) => l.action === "attendance.corrected" && (!meetingId || l.meetingId === meetingId)
    );
    return correctionLogs;
  }, [state.auditLogs, meetingId]);

  const [selectedId, setSelectedId] = useState<string>(logs[0]?.id || "");
  useEffect(() => {
    if (logs.length > 0 && !logs.some((l) => l.id === selectedId)) {
      setSelectedId(logs[0].id);
    }
  }, [logs, selectedId]);
  const activeLog =
    logs.find((l) => l.id === selectedId) || logs[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            Log koreksi kehadiran
          </h1>
          <p className="mt-1 text-[14px] text-fb-ink-secondary">
            {meeting
              ? `Riwayat koreksi untuk ${meeting.title}, ${formatLongDate(meeting.startsAt)}.`
              : "Riwayat koreksi untuk semua pertemuan."}
          </p>
        </div>

        <Link
          href={meetingId ? `/admin/records?meetingId=${meetingId}` : "/admin/records"}
          className="inline-flex h-[42px] items-center gap-2 rounded-[8px] border border-fb-border bg-white px-4 text-[13.5px] font-bold text-fb-ink transition-colors hover:bg-slate-50 self-start sm:self-auto"
        >
          <ArrowLeft className="h-[15px] w-[15px]" strokeWidth={2} />
          <span>Kembali ke rekap</span>
        </Link>
      </div>

      {/* Audit Table — Figma 1:2793 */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Perubahan status
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table role="grid" className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="h-[41px] bg-fb-slate-soft text-[12px] font-bold text-fb-ink-secondary">
                <th className="px-6 font-bold">Waktu</th>
                <th className="px-4 font-bold">Anggota</th>
                <th className="px-4 font-bold">Perubahan</th>
                <th className="px-4 font-bold">Admin</th>
                <th className="px-6 font-bold">Metode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fb-border text-[13.5px]">
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-8 text-center text-fb-ink-secondary"
                  >
                    Belum ada koreksi kehadiran yang tercatat.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const selected = activeLog?.id === log.id;
                  const changeText =
                    log.previousStatus && log.newStatus
                      ? `${attendanceStatusLabel(log.previousStatus, "admin")} → ${attendanceStatusLabel(log.newStatus, "admin")}`
                      : "Status diperbarui";
                  return (
                    <tr
                      key={log.id}
                      tabIndex={0}
                      aria-selected={selected}
                      onClick={() => setSelectedId(log.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(log.id);
                        }
                      }}
                      className={`h-[60px] cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-fb-blue ${
                        selected ? "bg-fb-blue-soft/60" : "bg-white hover:bg-fb-slate-muted"
                      }`}
                    >
                      <td className="px-6 font-bold text-fb-ink">
                        {formatShortDateYear(log.createdAt)} ·{" "}
                        {formatTimeWib(log.createdAt)}
                      </td>
                      <td className="px-4 text-fb-ink">
                        {log.targetUserName || "Anggota"}
                      </td>
                      <td className="px-4 text-fb-ink">{changeText}</td>
                      <td className="px-4 text-fb-ink">{log.actorName}</td>
                      <td className="px-6 font-bold text-fb-blue">
                        {log.methodLabel || "Koreksi manual"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Reason Card */}
      {activeLog && (
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-fb-ink">
            Alasan koreksi
          </h2>
          <p className="mt-2.5 text-[14px] text-fb-ink-secondary">
            {activeLog.reason}
          </p>
        </Card>
      )}
    </div>
  );
}

export default function AdminCorrectionLogsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
        </div>
      }
    >
      <AdminCorrectionLogsContent />
    </Suspense>
  );
}
