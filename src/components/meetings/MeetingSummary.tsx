"use client";

import React from "react";
import { formatFullDayDate } from "@/lib/format";

export interface MeetingSummaryData {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  checkinOpenTime: string;
  checkinCloseTime: string;
  lateAfterTime: string;
  participantCount: number;
  countsForStreak: boolean;
  mode: "one-time" | "recurring";
  frequency?: "weekly" | "monthly";
  endDate?: string;
  occurrenceCount?: number;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[36%_1fr] gap-3 py-2.5">
      <dt className="text-[13px] text-fb-ink-secondary">{label}</dt>
      <dd className="text-right text-[13px] font-bold text-fb-ink">{value || "—"}</dd>
    </div>
  );
}

const isoOf = (date: string) => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00+07:00` : "");

export function MeetingSummary({ data }: { data: MeetingSummaryData }) {
  const dateLabel = isoOf(data.date) ? formatFullDayDate(isoOf(data.date)) : "";
  const recurrence =
    data.mode === "recurring"
      ? `${data.frequency === "monthly" ? "Setiap bulan" : "Setiap minggu"}${
          data.endDate ? ` · sampai ${data.endDate}` : ""
        }`
      : "Sekali";

  return (
    <div data-testid="meeting-summary">
      <dl className="divide-y divide-fb-border">
        <div className="py-3"><dt className="sr-only">Nama</dt><dd className="text-base font-bold">{data.title || "Belum diberi nama"}</dd></div>
        <Row label="Tanggal" value={dateLabel} />
        <Row
          label="Waktu rapat"
          value={data.startTime && data.endTime ? `${data.startTime} – ${data.endTime} WIB` : ""}
        />
        <Row
          label="Jendela check-in"
          value={
            data.checkinOpenTime && data.checkinCloseTime
              ? `${data.checkinOpenTime} – ${data.checkinCloseTime} WIB`
              : ""
          }
        />
        <Row label="Batas keterlambatan" value={data.lateAfterTime ? `${data.lateAfterTime} WIB` : ""} />
        <Row
          label="Jumlah peserta"
          value={`${data.participantCount} anggota${data.participantCount === 0 ? " (belum dipilih)" : ""}`}
        />
        <Row
          label="Status streak"
          value={data.countsForStreak ? "Dihitung dalam streak" : "Tidak dihitung"}
        />
        <Row label="Pengulangan" value={recurrence} />
        {data.mode === "recurring" && typeof data.occurrenceCount === "number" && (
          <Row label="Jadwal akan dibuat" value={`${data.occurrenceCount} pertemuan`} />
        )}
      </dl>
    </div>
  );
}
