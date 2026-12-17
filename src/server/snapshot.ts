import "server-only";
import { closeDueMeetings } from "./closure";
import { databaseTime } from "./meeting-lock";
import { desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  attendanceCodes,
  attendanceRecords,
  attendanceSessions,
  auditLogs,
  leaveRequests,
  meetingParticipants,
  meetingSeries,
  meetings,
  memberProfiles,
  systemSettings,
  user,
} from "@/lib/db/schema";
import type { FlexMeetStateSnapshot } from "@/lib/api/contracts";
import type { Actor } from "@/server/http";
import {
  buildAudit,
  buildLeaves,
  buildMeetings,
  buildRecords,
  buildSeries,
  buildSessions,
  buildSettings,
  buildUserAccounts,
  defaultSettings,
} from "./serialize";

export function defaultSnapshot(): FlexMeetStateSnapshot {
  return {
    session: null,
    users: [],
    series: [],
    meetings: [],
    attendanceSessions: [],
    attendanceRecords: [],
    leaveRequests: [],
    auditLogs: [],
    settings: defaultSettings(),
  };
}

export async function loadSnapshot(actor: Actor): Promise<FlexMeetStateSnapshot> {
  await closeDueMeetings();
  // Read one consistent version even when a check-in or closure commits mid-read.
  return getDb().transaction(async (db) => {
    const admin = actor.role === "admin";
    const users = await db.select({ u: user, p: memberProfiles }).from(user)
      .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
      .where(admin ? undefined : eq(user.id, actor.userId))
      .orderBy(desc(user.createdAt));
    const accounts = buildUserAccounts(users);
    const self = accounts.find(a => a.id === actor.userId);
    const names = new Map(users.map(({ u }) => [u.id, u.name]));
    const leaves = await db.select().from(leaveRequests)
      .where(admin ? undefined : eq(leaveRequests.userId, actor.userId));
    if (!admin) {
      const ids = [...new Set(leaves.flatMap(l => l.reviewedBy ? [l.reviewedBy] : []))];
      if (ids.length) {
        const reviewers = await db.select({ id: user.id, name: user.name })
          .from(user).where(inArray(user.id, ids));
        for (const reviewer of reviewers) names.set(reviewer.id, reviewer.name);
      }
    }
    const roster = await db.select().from(meetingParticipants)
      .where(admin ? undefined : eq(meetingParticipants.userId, actor.userId));
    const ids = roster.map(row => row.meetingId);
    const events = await db.select().from(meetings)
      .where(admin ? undefined : inArray(meetings.id, ids)).orderBy(desc(meetings.startsAt));
    const series = await db.select().from(meetingSeries)
      .where(admin ? undefined : inArray(meetingSeries.id, [...new Set(events.flatMap(m => m.seriesId ? [m.seriesId] : []))]));
    const sessions = await db.select().from(attendanceSessions)
      .where(admin ? undefined : inArray(attendanceSessions.meetingId, ids));
    // Members never need the credential table, even for an open meeting.
    const codes = admin ? await db.select().from(attendanceCodes)
      .where(isNull(attendanceCodes.revokedAt)) : [];
    const records = await db.select().from(attendanceRecords)
      .where(admin ? undefined : eq(attendanceRecords.userId, actor.userId));
    const logs = admin ? await db.select().from(auditLogs)
      .where(eq(auditLogs.action, "attendance.corrected"))
      .orderBy(desc(auditLogs.createdAt)) : [];
    const [settings] = await db.select().from(systemSettings).limit(1);
    const serverNow = await databaseTime(db);
    return {
      serverNow: serverNow.toISOString(),
      session: self ? { user: self, authenticatedAt: actor.authenticatedAt } : null,
      users: accounts,
      series: admin ? buildSeries(series) : [],
      meetings: buildMeetings(events, roster, series),
      attendanceSessions: buildSessions(sessions, codes, { includeSecrets: admin, now: serverNow }),
      attendanceRecords: buildRecords(records),
      leaveRequests: buildLeaves(leaves, names, { records, meetings: events }),
      auditLogs: buildAudit(logs, names),
      settings: buildSettings(settings ?? null),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
