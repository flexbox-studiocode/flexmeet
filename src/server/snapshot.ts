import "server-only";
import { desc, eq } from "drizzle-orm";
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
  const db = getDb();
  const isAdmin = actor.role === "admin";

  const userRows = await db
    .select({ u: user, p: memberProfiles })
    .from(user)
    .leftJoin(memberProfiles, eq(memberProfiles.userId, user.id))
    .orderBy(desc(user.createdAt));

  const accounts = buildUserAccounts(userRows);
  const names = new Map(userRows.map((row) => [row.u.id, row.u.name]));

  const seriesRows = await db.select().from(meetingSeries).orderBy(desc(meetingSeries.createdAt));

  const participantRows = await db.select().from(meetingParticipants);
  const meetingRows = await db.select().from(meetings).orderBy(desc(meetings.startsAt));
  const meetingDtos = buildMeetings(meetingRows, participantRows, seriesRows);

  // Members only see sessions/records/leaves for meetings they participate in.
  const myMeetingIds = isAdmin
    ? null
    : new Set(
        participantRows
          .filter((p) => p.userId === actor.userId)
          .map((p) => p.meetingId)
      );

  const sessionRows = await db.select().from(attendanceSessions);
  const visibleSessions = myMeetingIds
    ? sessionRows.filter((s) => myMeetingIds.has(s.meetingId))
    : sessionRows;

  const allCodes = await db.select().from(attendanceCodes);

  const sessionsDto = buildSessions(visibleSessions, allCodes, {
    includeSecrets: isAdmin,
  });

  const recordRows = isAdmin
    ? await db.select().from(attendanceRecords)
    : await db
        .select()
        .from(attendanceRecords)
        .where(eq(attendanceRecords.userId, actor.userId));

  const leaveRows = isAdmin
    ? await db.select().from(leaveRequests)
    : await db.select().from(leaveRequests).where(eq(leaveRequests.userId, actor.userId));

  const auditRows = isAdmin
    ? await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(200)
    : [];

  const [settingsRow] = await db.select().from(systemSettings).limit(1);

  const self = accounts.find((a) => a.id === actor.userId) ?? null;

  const visibleMeetings = myMeetingIds
    ? meetingDtos
        .filter((m) => myMeetingIds.has(m.id))
        .map((m) => ({ ...m, participantIds: [actor.userId] }))
    : meetingDtos;

  return {
    session: self
      ? { user: self, authenticatedAt: actor.authenticatedAt }
      : null,
    users: isAdmin ? accounts : self ? [self] : [],
    series: isAdmin ? buildSeries(seriesRows) : [],
    meetings: visibleMeetings,
    attendanceSessions: sessionsDto,
    attendanceRecords: buildRecords(recordRows),
    leaveRequests: buildLeaves(leaveRows, names, {
      records: recordRows,
      meetings: meetingRows,
    }),
    auditLogs: buildAudit(auditRows, names),
    settings: buildSettings(settingsRow ?? null),
  };
}
