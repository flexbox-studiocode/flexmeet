"use client";

import { useEffect, useReducer } from "react";
import { useFlexMeet } from "@/context/FlexMeetContext";
import type { AttendanceSession, Meeting } from "@/lib/types";

/**
 * Wake at exact UI transitions between snapshot refreshes. Server validation
 * remains authoritative. Demo snapshots use fixed fixtures without serverNow.
 */
export function useSessionWindow(meeting?: Meeting | null, session?: AttendanceSession | null) {
  const { state, clockOffsetMs } = useFlexMeet();
  const [, wake] = useReducer((n: number) => n + 1, 0);
  const now = state.serverNow ? Date.now() + clockOffsetMs : null;
  const end = Math.min(
    Date.parse(session?.checkinClosesAt ?? meeting?.checkinClosesAt ?? ""),
    Date.parse(meeting?.endsAt ?? "")
  );
  const start = Date.parse(session?.checkinOpensAt ?? meeting?.checkinOpensAt ?? "");
  const qrEnd = Date.parse(session?.qrExpiresAt ?? "");
  const next = now !== null && session?.status === "open"
    ? Math.min(...[start, end, qrEnd].filter(time => time > now))
    : Infinity;

  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const delay = Math.min(2_147_483_647, Math.max(0, next - Date.now() - clockOffsetMs) + 5);
    const timer = window.setTimeout(wake, delay);
    return () => window.clearTimeout(timer);
  }, [next, clockOffsetMs]);

  const closed = session?.status === "closed" || meeting?.status === "completed" ||
    (session?.status === "open" && now !== null && now >= end);
  const open = session?.status === "open" && !closed && meeting?.status !== "cancelled";
  const early = open && now !== null && now < start;
  const qrValue = open && (now === null || now < qrEnd) ? session?.qrCodeValue : null;
  return { open, closed, early, qrValue };
}
