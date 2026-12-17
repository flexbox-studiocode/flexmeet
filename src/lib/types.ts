export type UserRole = "admin" | "member";

export type AccountStatus = "invited" | "active" | "suspended" | "archived";

export type MeetingStatus = "scheduled" | "ongoing" | "completed" | "cancelled";

export type RecurrenceFrequency = "weekly" | "monthly";

export type SessionStatus = "not_open" | "open" | "closed";

export type AttendanceStatus =
  | "present"
  | "late"
  | "pending_review"
  | "excused"
  | "absent";

export type CheckinMethod = "qr" | "token" | "manual";

export type LeaveRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "withdrawn";

/** `meeting` = one meeting; `period` = every required meeting in a date range. */
export type LeaveRequestType = "meeting" | "period";

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  memberCode: string | null;
  accountStatus: AccountStatus;
  initials: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
  /** Set when the membership was archived; null for every live account. */
  archivedAt?: string | null;
}

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number;
  weekday?: number; // 0 (Sunday) - 6 (Saturday)
  monthDay?: number;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

export interface MeetingSeries {
  id: string;
  title: string;
  description: string;
  timezone: string;
  recurrenceRule: RecurrenceRule;
  defaultStartTime: string; // HH:mm
  durationMinutes: number;
  defaultCheckinLeadMinutes: number;
  defaultCheckinCloseMinutes: number;
  defaultLateAfterMinutes: number;
  countsForStreak: boolean;
  status: "active" | "paused" | "archived";
  createdBy: string;
  createdAt: string;
}

export interface Meeting {
  id: string;
  seriesId: string | null;
  recurrenceLabel: "Sekali" | "Mingguan" | "Bulanan";
  title: string;
  description: string;
  location: string;
  startsAt: string; // ISO string
  endsAt: string;
  checkinOpensAt: string;
  checkinClosesAt: string;
  lateAfter: string;
  countsForStreak: boolean;
  /** Required meetings count towards the attendance report denominator. */
  isRequired?: boolean;
  status: MeetingStatus;
  participantIds: string[];
  createdBy: string;
  createdAt: string;
}

export interface AttendanceSession {
  id: string;
  meetingId: string;
  status: SessionStatus;
  openedAt: string | null;
  closedAt: string | null;
  openedBy: string | null;
  closedBy: string | null;
  qrCodeValue: string | null;
  qrExpiresAt: string | null;
  backupToken: string | null; // Displayed to admin only when generated
  backupTokenVisible: boolean;
  backupTokenExpiresAt: string | null;
  checkinOpensAt: string;
  checkinClosesAt: string;
  lateAfter: string;
}

export interface AttendanceRecord {
  id: string;
  meetingId: string;
  userId: string;
  status: AttendanceStatus;
  checkinMethod: CheckinMethod | null;
  checkedInAt: string | null;
  recordedBy: string | null;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Attendance rows linked to a leave request, shown to the member and admin. */
export interface LeaveRequestAttendance {
  meetingId: string;
  meetingTitle: string;
  startsAt: string;
  status: AttendanceStatus;
  checkedInAt: string | null;
  checkinMethod: CheckinMethod | null;
  adminNote: string | null;
}

export interface LeaveRequest {
  id: string;
  requestType?: LeaveRequestType;
  meetingId: string | null; // null for period requests
  startDate: string | null; // YYYY-MM-DD, period requests only
  endDate: string | null; // YYYY-MM-DD, inclusive
  userId: string;
  reason: string;
  description: string | null;
  evidenceName: string | null;
  evidencePreviewUrl: string | null; // Client-side preview URL; production uses authenticated stream route
  status: LeaveRequestStatus;
  /** True when the member already had a present/late record at submission. */
  submittedAfterCheckin?: boolean;
  /** Explicit attendance correction chosen by the admin; null = none. */
  attendanceAction?: AttendanceStatus | null;
  previousAttendanceStatus?: AttendanceStatus | null;
  newAttendanceStatus?: AttendanceStatus | null;
  relatedAttendance?: LeaveRequestAttendance[];
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MemberStreak {
  userId: string;
  currentStreak: number;
  longestStreak: number;
  recentMeetings: Array<{
    meetingId: string;
    title: string;
    dateLabel: string;
    status: AttendanceStatus;
    attended: boolean;
  }>;
  calculatedAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action:
    | "member.created"
    | "member.updated"
    | "member.avatar_updated"
    | "member.suspended"
    | "member.reactivated"
    | "member.password_reset"
    | "member.archived"
    | "member.unarchived"
    | "member.deleted"
    | "permission.approved"
    | "permission.rejected"
    | "permission.withdrawn"
    | "attendance.corrected"
    | "meeting.cancelled"
    | "meeting.deleted"
    | "meeting.auto_completed"
    | "session.opened"
    | "session.closed"
    | "session.auto_closed"
    | "qr.regenerated"
    | "token.generated";
  entityType: "member" | "meeting" | "attendance" | "permission" | "session";
  entityId: string;
  meetingId?: string;
  targetUserName?: string;
  previousStatus?: AttendanceStatus;
  newStatus?: AttendanceStatus;
  methodLabel?: string;
  reason: string;
  createdAt: string;
}

export interface SystemSettings {
  timezone: string;
  checkinLeadMinutes: number;
  checkinCloseMinutes: number;
  lateAfterMinutes: number;
  backupTokenLength: number;
}

export interface AuthSession {
  user: UserAccount;
  authenticatedAt: string;
}

export interface CheckinResult {
  record: AttendanceRecord;
  meeting: Meeting;
  newStreak: number;
}
