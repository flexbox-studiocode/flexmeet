"use client";

import React from "react";
import { isValidHhmm } from "@/lib/meeting-schedule";

interface CheckinTimelineProps {
  startTime: string;
  endTime: string;
  checkinOpenTime: string;
  checkinCloseTime: string;
  lateAfterTime: string;
}

const minute = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));

/**
 * Visual check-in window: where check-in opens, when lateness starts, when it
 * closes, and when the meeting ends. Purely a preview — the server revalidates.
 */
export function CheckinTimeline({
  startTime,
  endTime,
  checkinOpenTime,
  checkinCloseTime,
  lateAfterTime,
}: CheckinTimelineProps) {
  const values = [startTime, endTime, checkinOpenTime, checkinCloseTime, lateAfterTime];
  if (!values.every(isValidHhmm)) {
    return (
      <div className="rounded-[10px] border border-dashed border-[#d8e2f2] bg-[#f8fbff] px-4 py-5 text-center text-[12.5px] text-[#4a5d7a]">
        Lengkapi waktu mulai, selesai, dan jendela check-in untuk melihat linimasa.
      </div>
    );
  }

  const points = values.map(minute);
  const rawMin = Math.min(...points);
  const rawMax = Math.max(...points);
  const span = Math.max(rawMax - rawMin, 1);
  const pos = (value: string) => ((minute(value) - rawMin) / span) * 100;

  const markers = [
    { label: "Buka check-in", value: checkinOpenTime, tone: "bg-[#2052a0]" },
    { label: "Rapat mulai", value: startTime, tone: "bg-[#162644]" },
    { label: "Batas keterlambatan", value: lateAfterTime, tone: "bg-[#a15a00]" },
    { label: "Tutup check-in", value: checkinCloseTime, tone: "bg-[#2052a0]" },
    { label: "Rapat berakhir", value: endTime, tone: "bg-[#162644]" },
  ];

  return (
    <div data-testid="checkin-timeline" className="rounded-[10px] border border-[#d8e2f2] bg-[#f8fbff] px-4 pb-12 pt-6">
      <div className="relative h-[6px] w-full rounded-full bg-[#d8e2f2]">
        <div
          className="absolute inset-y-0 rounded-full bg-[#2052a0]/70"
          style={{ left: `${pos(checkinOpenTime)}%`, right: `${100 - pos(checkinCloseTime)}%` }}
        />
        {markers.map((marker) => (
          <span
            key={marker.label}
            className={`absolute top-1/2 h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ${marker.tone}`}
            style={{ left: `${pos(marker.value)}%` }}
            title={`${marker.label} ${marker.value}`}
          />
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[12px] text-[#4a5d7a] sm:grid-cols-3">
        {markers.map((marker) => (
          <li key={marker.label} className="flex items-center gap-2">
            <span className={`inline-block h-[8px] w-[8px] rounded-full ${marker.tone}`} />
            <span>
              {marker.label} <span className="font-bold tabular-nums text-[#162644]">{marker.value}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
