/**
 * FlexMeet domain schema (public PostgreSQL schema).
 *
 * Auth identities/sessions live in `auth.ts` (Better Auth). Application data
 * references `user.id` (text) as the canonical actor id. All timestamps are
 * `timestamptz`; the application timezone is Asia/Jakarta.
 */
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

/* -------------------------------------------------------------------------- */
/* Enums                                                                      */
/* -------------------------------------------------------------------------- */

export const accountStatusEnum = pgEnum("account_status", [
  "invited",
  "active",
  "suspended",
  // Archived membership: cannot sign in, kept out of the active member list,
  // but every historical attendance/leave row is preserved for reporting.
  "archived",
]);

export const meetingStatusEnum = pgEnum("meeting_status", [
  "scheduled",
  "ongoing",
  "completed",
  "cancelled",
]);

export const seriesStatusEnum = pgEnum("series_status", [
  "active",
  "paused",
  "archived",
]);

export const sessionStatusEnum = pgEnum("session_status", [
  "not_open",
  "open",
  "closed",
]);

export const attendanceStatusEnum = pgEnum("attendance_status", [
  "present",
  "late",
  "pending_review",
  "excused",
  "absent",
]);

export const checkinMethodEnum = pgEnum("checkin_method", [
  "qr",
  "token",
  "manual",
]);

export const leaveStatusEnum = pgEnum("leave_status", [
  "pending",
  "approved",
  "rejected",
  "withdrawn",
]);

export const leaveRequestTypeEnum = pgEnum("leave_request_type", [
  "meeting",
  "period",
]);

export const codeTypeEnum = pgEnum("attendance_code_type", [
  "qr",
  "backup_token",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

/* -------------------------------------------------------------------------- */
/* Members                                                                    */
/* -------------------------------------------------------------------------- */

export const memberProfiles = pgTable(
  "member_profiles",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    memberCode: text("member_code").unique(),
    accountStatus: accountStatusEnum("account_status")
      .default("invited")
      .notNull(),
    avatarPath: text("avatar_path"),
    // Archived memberships keep their identity and history; `suspended` stays
    // reversible (can be reactivated as-is), `archived` marks the membership as
    // closed for good while the historical rows remain reportable.
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archivedBy: text("archived_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [index("member_profiles_status_idx").on(table.accountStatus)]
);

export const accountActivationTokens = pgTable(
  "account_activation_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("activation_user_idx").on(table.userId)]
);

/* -------------------------------------------------------------------------- */
/* Meetings                                                                   */
/* -------------------------------------------------------------------------- */

export const meetingSeries = pgTable("meeting_series", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  location: text("location"),
  timezone: text("timezone").default("Asia/Jakarta").notNull(),
  recurrenceRule: jsonb("recurrence_rule").notNull(),
  defaultStartTime: text("default_start_time").notNull(),
  durationMinutes: integer("duration_minutes").default(60).notNull(),
  defaultCheckinLeadMinutes: integer("default_checkin_lead_minutes")
    .default(5)
    .notNull(),
  defaultCheckinCloseMinutes: integer("default_checkin_close_minutes")
    .default(20)
    .notNull(),
  defaultLateAfterMinutes: integer("default_late_after_minutes")
    .default(10)
    .notNull(),
  countsForStreak: boolean("counts_for_streak").default(true).notNull(),
  status: seriesStatusEnum("status").default("active").notNull(),
  createdBy: text("created_by")
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  ...timestamps,
});

export const meetings = pgTable(
  "meetings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    seriesId: uuid("series_id").references(() => meetingSeries.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description"),
    location: text("location"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    checkinOpensAt: timestamp("checkin_opens_at", {
      withTimezone: true,
    }).notNull(),
    checkinClosesAt: timestamp("checkin_closes_at", {
      withTimezone: true,
    }).notNull(),
    lateAfter: timestamp("late_after", { withTimezone: true }).notNull(),
    countsForStreak: boolean("counts_for_streak").default(true).notNull(),
    // Required meetings are part of the attendance-report denominator. An
    // optional meeting is still visible/history-only and never counted absent.
    isRequired: boolean("is_required").default(true).notNull(),
    status: meetingStatusEnum("status").default("scheduled").notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    ...timestamps,
  },
  (table) => [
    index("meetings_starts_status_idx").on(table.startsAt, table.status),
    index("meetings_status_ends_idx").on(table.status, table.endsAt),
    index("meetings_series_idx").on(table.seriesId, table.startsAt),
    check("meeting_ends_after_starts", sql`${table.endsAt} > ${table.startsAt}`),
    check(
      "meeting_checkin_window_valid",
      sql`${table.checkinClosesAt} > ${table.checkinOpensAt}`
    ),
  ]
);

export const meetingParticipants = pgTable(
  "meeting_participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    addedBy: text("added_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("meeting_participant_unique").on(table.meetingId, table.userId),
    index("meeting_participant_user_idx").on(table.userId, table.meetingId),
  ]
);

/* -------------------------------------------------------------------------- */
/* Attendance                                                                 */
/* -------------------------------------------------------------------------- */

export const attendanceSessions = pgTable(
  "attendance_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    meetingId: uuid("meeting_id")
      .notNull()
      .unique()
      .references(() => meetings.id, { onDelete: "cascade" }),
    status: sessionStatusEnum("status").default("not_open").notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    openedBy: text("opened_by").references(() => user.id, {
      onDelete: "set null",
    }),
    closedBy: text("closed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    checkinOpensAt: timestamp("checkin_opens_at", {
      withTimezone: true,
    }).notNull(),
    checkinClosesAt: timestamp("checkin_closes_at", {
      withTimezone: true,
    }).notNull(),
    lateAfter: timestamp("late_after", { withTimezone: true }).notNull(),
    backupTokenVisible: boolean("backup_token_visible").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("attendance_sessions_status_closes_idx").on(
      table.status,
      table.checkinClosesAt
    ),
  ]
);

export const attendanceCodes = pgTable(
  "attendance_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => attendanceSessions.id, { onDelete: "cascade" }),
    codeType: codeTypeEnum("code_type").notNull(),
    secretHash: text("secret_hash").notNull().unique(),
    // AES-256-GCM encrypted raw secret; server-only, used solely to re-display
    // the static QR / backup token to an authorized admin. Never sent to members
    // and never written to logs.
    secretCiphertext: text("secret_ciphertext").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("attendance_codes_session_idx").on(
      table.sessionId,
      table.codeType,
      table.expiresAt
    ),
  ]
);

export const attendanceCodeAttempts = pgTable(
  "attendance_code_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => attendanceSessions.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    ipFingerprint: text("ip_fingerprint"),
    succeeded: boolean("succeeded").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("attendance_attempts_session_idx").on(
      table.sessionId,
      table.createdAt
    ),
  ]
);

export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: attendanceStatusEnum("status").notNull(),
    checkinMethod: checkinMethodEnum("checkin_method"),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    recordedBy: text("recorded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    adminNote: text("admin_note"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("attendance_record_meeting_user_unique").on(
      table.meetingId,
      table.userId
    ),
    index("attendance_record_user_idx").on(table.userId, table.meetingId),
    index("attendance_record_meeting_status_idx").on(
      table.meetingId,
      table.status
    ),
    check(
      "attendance_actual_requires_checkin",
      sql`(${table.status} NOT IN ('present','late')) OR (${table.checkedInAt} IS NOT NULL AND ${table.checkinMethod} IS NOT NULL)`
    ),
  ]
);

export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    meetingId: uuid("meeting_id").references(() => meetings.id, {
      onDelete: "cascade",
    }),
    requestType: leaveRequestTypeEnum("request_type").default("meeting").notNull(),
    startDate: date("start_date"),
    endDate: date("end_date"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    description: text("description"),
    evidencePath: text("evidence_path"),
    evidenceName: text("evidence_name"),
    evidenceMimeType: text("evidence_mime_type"),
    evidenceSize: integer("evidence_size"),
    status: leaveStatusEnum("status").default("pending").notNull(),
    // A member may already have checked in when submitting (e.g. filed leave
    // after attending). The submission never rewrites attendance; the flag lets
    // the admin review see that the member attended before asking for leave.
    submittedAfterCheckin: boolean("submitted_after_checkin")
      .default(false)
      .notNull(),
    // Explicit, admin-chosen attendance correction attached to the decision.
    // Null means "no correction": the original attendance record is untouched.
    attendanceAction: attendanceStatusEnum("attendance_action"),
    previousAttendanceStatus: attendanceStatusEnum("previous_attendance_status"),
    newAttendanceStatus: attendanceStatusEnum("new_attendance_status"),
    reviewedBy: text("reviewed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("leave_request_meeting_user_unique").on(
      table.meetingId,
      table.userId
    ),
    index("leave_request_status_idx").on(table.status, table.createdAt),
    index("leave_request_user_idx").on(table.userId, table.createdAt),
    index("leave_request_period_idx").on(
      table.userId,
      table.startDate,
      table.endDate
    ),
    check(
      "leave_request_target_valid",
      sql`(${table.requestType} = 'meeting' AND ${table.meetingId} IS NOT NULL) OR (${table.requestType} = 'period' AND ${table.meetingId} IS NULL AND ${table.startDate} IS NOT NULL AND ${table.endDate} IS NOT NULL AND ${table.endDate} >= ${table.startDate})`
    ),
  ]
);

export const memberStreaks = pgTable(
  "member_streaks",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    currentStreak: integer("current_streak").default(0).notNull(),
    longestStreak: integer("longest_streak").default(0).notNull(),
    lastCountedMeetingId: uuid("last_counted_meeting_id").references(
      () => meetings.id,
      { onDelete: "set null" }
    ),
    calculatedAt: timestamp("calculated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check("streak_current_non_negative", sql`${table.currentStreak} >= 0`),
    check("streak_longest_non_negative", sql`${table.longestStreak} >= 0`),
  ]
);

/* -------------------------------------------------------------------------- */
/* Audit + settings                                                           */
/* -------------------------------------------------------------------------- */

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    meetingId: uuid("meeting_id").references(() => meetings.id, {
      onDelete: "set null",
    }),
    targetUserName: text("target_user_name"),
    previousStatus: attendanceStatusEnum("previous_status"),
    newStatus: attendanceStatusEnum("new_status"),
    methodLabel: text("method_label"),
    reason: text("reason"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("audit_entity_idx").on(
      table.entityType,
      table.entityId,
      table.createdAt
    ),
    index("audit_actor_idx").on(table.actorId, table.createdAt),
    index("audit_logs_action_created_idx").on(table.action, table.createdAt),
  ]
);

export const systemSettings = pgTable("system_settings", {
  id: text("id").primaryKey().default("default"),
  timezone: text("timezone").default("Asia/Jakarta (WIB)").notNull(),
  checkinLeadMinutes: integer("checkin_lead_minutes").default(5).notNull(),
  checkinCloseMinutes: integer("checkin_close_minutes").default(20).notNull(),
  lateAfterMinutes: integer("late_after_minutes").default(10).notNull(),
  backupTokenLength: integer("backup_token_length").default(8).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

/* -------------------------------------------------------------------------- */
/* Relations (for query helpers)                                              */
/* -------------------------------------------------------------------------- */

export const meetingsRelations = relations(meetings, ({ one, many }) => ({
  series: one(meetingSeries, {
    fields: [meetings.seriesId],
    references: [meetingSeries.id],
  }),
  participants: many(meetingParticipants),
  session: one(attendanceSessions),
}));

export const meetingParticipantsRelations = relations(
  meetingParticipants,
  ({ one }) => ({
    meeting: one(meetings, {
      fields: [meetingParticipants.meetingId],
      references: [meetings.id],
    }),
  })
);
