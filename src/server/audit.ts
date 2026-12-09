import "server-only";
import { getDb } from "@/lib/db";
import { auditLogs } from "@/lib/db/schema";
import type { AttendanceStatus } from "@/lib/types";

export interface AuditInput {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  meetingId?: string | null;
  targetUserName?: string | null;
  previousStatus?: AttendanceStatus | null;
  newStatus?: AttendanceStatus | null;
  methodLabel?: string | null;
  reason: string;
}

/** Append an audit-trail row. Failures here must never break the main action. */
export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await getDb().insert(auditLogs).values({
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      meetingId: input.meetingId ?? null,
      targetUserName: input.targetUserName ?? null,
      previousStatus: input.previousStatus ?? null,
      newStatus: input.newStatus ?? null,
      methodLabel: input.methodLabel ?? null,
      reason: input.reason,
    });
  } catch (err) {
    console.error(
      "[flexmeet] audit log failed:",
      err instanceof Error ? err.message : err
    );
  }
}
