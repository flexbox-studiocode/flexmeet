"use client";

import { useEffect, useRef } from "react";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { leaveStatusLabel } from "@/lib/format";

const STORAGE_PREFIX = "flexmeet:leave-seen:";

/**
 * In-app notification for real leave decisions.
 *
 * There is no notifications table, so this derives from the snapshot the member
 * already receives: any `approved`/`rejected` request whose `reviewedAt` is
 * newer than the last time this member saw their decisions is announced once.
 * The first visit only records a baseline, so nothing is invented.
 */
export function LeaveDecisionWatcher() {
  const { state, currentUser, showToast } = useFlexMeet();
  const memberId = currentUser?.role === "member" ? currentUser.id : null;
  const announced = useRef(false);

  useEffect(() => {
    if (!memberId || announced.current) return;
    const mine = state.leaveRequests.filter(
      (lr) =>
        lr.userId === memberId &&
        (lr.status === "approved" || lr.status === "rejected")
    );
    if (mine.length === 0) return;

    const key = `${STORAGE_PREFIX}${memberId}`;
    let lastSeen: string | null = null;
    try {
      lastSeen = window.localStorage.getItem(key);
    } catch {
      lastSeen = null;
    }

    if (lastSeen) {
      const cutoff = new Date(lastSeen).getTime();
      const fresh = mine
        .filter((lr) => lr.reviewedAt && new Date(lr.reviewedAt).getTime() > cutoff)
        .sort(
          (a, b) =>
            new Date(a.reviewedAt as string).getTime() -
            new Date(b.reviewedAt as string).getTime()
        );
      for (const lr of fresh) {
        showToast(
          `Pengajuan izin ${leaveStatusLabel(lr.status).toLowerCase()}`,
          lr.reviewNote?.trim()
            ? `Catatan admin: ${lr.reviewNote}`
            : "Buka halaman Izin untuk melihat detail keputusan."
        );
      }
    }

    announced.current = true;
    try {
      window.localStorage.setItem(key, new Date().toISOString());
    } catch {
      // storage unavailable (private mode): notifications simply don't repeat
    }
  }, [memberId, state.leaveRequests, showToast]);

  return null;
}
