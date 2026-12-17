import "server-only";
import { and, eq, gte, inArray, lte, ne, or } from "drizzle-orm";
import { attendanceRecords, leaveRequests, meetingParticipants, meetings } from "@/lib/db/schema";
import { jakartaTodayIso } from "@/lib/datetime";
import type { Transaction } from "./meeting-lock";

type Leave = typeof leaveRequests.$inferSelect;

// Lock in the same order for overlapping periods, before changing the leave.
export async function lockLeaveMeetings(tx: Transaction, leave: Leave) {
  return tx.select({ id: meetings.id, startsAt: meetings.startsAt }).from(meetings)
    .innerJoin(meetingParticipants, eq(meetingParticipants.meetingId, meetings.id))
    .where(and(
      eq(meetingParticipants.userId, leave.userId),
      ne(meetings.status, "cancelled"),
      leave.meetingId ? eq(meetings.id, leave.meetingId) : and(
        gte(meetings.startsAt, new Date(`${leave.startDate}T00:00:00+07:00`)),
        lte(meetings.startsAt, new Date(`${leave.endDate}T23:59:59.999+07:00`))
      )
    )).orderBy(meetings.id).for("update", { of: meetings });
}

// Resolve a placeholder left by automatic closure, preserving any other leave.
export async function resolvePending(tx: Transaction, userId: string, meeting: { id: string; startsAt: Date }) {
  const day = jakartaTodayIso(meeting.startsAt);
  const others = await tx.select({ status: leaveRequests.status }).from(leaveRequests)
    .where(and(eq(leaveRequests.userId, userId), inArray(leaveRequests.status, ["approved", "pending"]),
      or(eq(leaveRequests.meetingId, meeting.id),
        and(lte(leaveRequests.startDate, day), gte(leaveRequests.endDate, day)))));
  const approved = others.some(row => row.status === "approved");
  if (!approved && others.length) return;
  await tx.update(attendanceRecords).set({ status: approved ? "excused" : "absent", updatedAt: new Date() })
    .where(and(eq(attendanceRecords.meetingId, meeting.id), eq(attendanceRecords.userId, userId),
      eq(attendanceRecords.status, "pending_review")));
}
