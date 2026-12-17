import type {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  AuditLog,
  AuthSession,
  CheckinResult,
  LeaveRequest,
  Meeting,
  MeetingSeries,
  RecurrenceFrequency,
  SystemSettings,
  UserAccount,
} from "../types";

export interface LoginDto {
  email: string;
  password: string;
}

export interface ActivateAccountDto {
  email: string;
  password: string;
  token?: string;
}

export interface CheckinQrDto {
  qrCredential: string;
  meetingId?: string;
}

export interface CheckinTokenDto {
  token: string;
  meetingId?: string;
}

export interface SubmitLeaveRequestDto {
  /** Defaults to `meeting` when omitted, preserving the meeting-only flow. */
  requestType?: "meeting" | "period";
  /** Required for `meeting` requests. */
  meetingId?: string;
  /** Required for `period` requests: inclusive date range (YYYY-MM-DD). */
  startDate?: string;
  endDate?: string;
  reason: string;
  description?: string;
  evidenceName?: string | null;
  evidencePreviewUrl?: string | null;
}

export interface ReviewLeaveRequestDto {
  requestId: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
  /**
   * Explicit attendance correction chosen by the admin. Omit to leave the
   * attendance record untouched (approving never silently rewrites a present).
   */
  attendanceAction?: AttendanceStatus;
  /** Required whenever `attendanceAction` is set. */
  correctionReason?: string;
}

export interface CreateMemberDto {
  name: string;
  email: string;
  memberCode?: string;
  /** Opsional: kata sandi awal untuk direct provisioning. */
  password?: string;
  /** `direct` membuat akun langsung aktif; default `invite`. */
  provisionMode?: "invite" | "direct";
}

export interface UpdateMemberDto {
  memberId: string;
  name: string;
  email: string;
  memberCode?: string;
}

/** Hasil operasi avatar: URL sajikan atau `null` bila avatar dihapus. */
export interface MemberAvatarResult {
  avatarUrl: string | null;
}

export interface CreateOneTimeMeetingDto {
  title: string;
  description?: string;
  location?: string;
  date: string;
  startTime: string;
  endTime: string;
  checkinOpenTime: string;
  checkinCloseTime: string;
  lateAfterTime: string;
  countsForStreak: boolean;
  participantIds: string[];
}

export interface CreateRecurringSeriesDto {
  title: string;
  description?: string;
  location?: string;
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string;
  endDate?: string;
  startTime: string;
  endTime: string;
  checkinOpenTime: string;
  checkinCloseTime: string;
  lateAfterTime: string;
  countsForStreak: boolean;
  participantIds: string[];
}

export interface OpenAttendanceSessionDto {
  meetingId: string;
  checkinOpensAt: string;
  checkinClosesAt: string;
  lateAfter: string;
  qrExpiresAt: string;
}

export interface CorrectAttendanceDto {
  recordId: string;
  status: AttendanceStatus;
  reason: string;
}

export interface FlexMeetStateSnapshot {
  serverNow?: string;
  session: AuthSession | null;
  users: UserAccount[];
  series: MeetingSeries[];
  meetings: Meeting[];
  attendanceSessions: AttendanceSession[];
  attendanceRecords: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  auditLogs: AuditLog[];
  settings: SystemSettings;
}

export interface FlexMeetService {
  getSnapshot(): Promise<FlexMeetStateSnapshot>;
  resetDemoData(): Promise<FlexMeetStateSnapshot>;

  // Auth
  login(dto: LoginDto): Promise<AuthSession>;
  loginDemoAdmin(): Promise<AuthSession>;
  loginDemoMember(): Promise<AuthSession>;
  activateAccount(dto: ActivateAccountDto): Promise<AuthSession>;
  logout(): Promise<void>;

  // Member check-in & permissions
  checkinWithQr(dto: CheckinQrDto): Promise<CheckinResult>;
  checkinWithToken(dto: CheckinTokenDto): Promise<CheckinResult>;
  submitLeaveRequest(dto: SubmitLeaveRequestDto): Promise<LeaveRequest>;
  withdrawLeaveRequest(requestId: string): Promise<LeaveRequest>;

  // Admin: Members
  createMember(dto: CreateMemberDto): Promise<UserAccount>;
  updateMember(dto: UpdateMemberDto): Promise<UserAccount>;
  setMemberStatus(
    memberId: string,
    status: "active" | "suspended"
  ): Promise<UserAccount>;
  /** Archive a membership; history is preserved and login is blocked. */
  archiveMember(memberId: string, reason?: string): Promise<UserAccount>;
  /** Restore an archived membership. Old sessions are never restored. */
  restoreMember(memberId: string, reason?: string): Promise<UserAccount>;
  /** Hard delete an account with no business history. */
  deleteMember(memberId: string): Promise<void>;
  setMemberPassword(memberId: string, password: string): Promise<void>;
  uploadMemberAvatar(
    memberId: string,
    dataUrl: string
  ): Promise<MemberAvatarResult>;
  removeMemberAvatar(memberId: string): Promise<MemberAvatarResult>;

  // Admin: Meetings & Participants
  createOneTimeMeeting(dto: CreateOneTimeMeetingDto): Promise<Meeting>;
  createRecurringSeries(dto: CreateRecurringSeriesDto): Promise<{
    series: MeetingSeries;
    meetings: Meeting[];
  }>;
  updateMeetingParticipants(
    meetingId: string,
    participantIds: string[]
  ): Promise<Meeting>;
  deleteMeeting(meetingId: string): Promise<void>;
  cancelMeeting(meetingId: string): Promise<void>;

  // Admin: Attendance Session Control
  openAttendanceSession(
    dto: OpenAttendanceSessionDto
  ): Promise<AttendanceSession>;
  closeAttendanceSession(meetingId: string): Promise<AttendanceSession>;
  regenerateSessionQr(meetingId: string): Promise<AttendanceSession>;
  generateBackupToken(meetingId: string): Promise<AttendanceSession>;
  toggleBackupTokenVisibility(meetingId: string): Promise<AttendanceSession>;

  // Admin: Attendance Corrections & Permissions
  correctAttendance(dto: CorrectAttendanceDto): Promise<AttendanceRecord>;
  reviewLeaveRequest(dto: ReviewLeaveRequestDto): Promise<LeaveRequest>;
}
