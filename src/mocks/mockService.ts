import type {
  ActivateAccountDto,
  CheckinQrDto,
  CheckinTokenDto,
  CorrectAttendanceDto,
  CreateMemberDto,
  CreateOneTimeMeetingDto,
  CreateRecurringSeriesDto,
  FlexMeetService,
  FlexMeetStateSnapshot,
  LoginDto,
  MemberAvatarResult,
  OpenAttendanceSessionDto,
  ReviewLeaveRequestDto,
  SubmitLeaveRequestDto,
  UpdateMemberDto,
} from "../lib/api/contracts";
import type {
  AttendanceRecord,
  AttendanceSession,
  AuthSession,
  CheckinResult,
  LeaveRequest,
  Meeting,
  MeetingSeries,
  UserAccount,
} from "../lib/types";
import { createInitialSeed } from "./seed";
import { calculateMemberStreak } from "../lib/streak";
import { generateRecurringOccurrences } from "../lib/recurrence";
import { getInitials } from "../lib/format";

const AUTH_SESSION_STORAGE_KEY = "flexmeet_auth_session_mock_v1";
const MOCK_STATE_STORAGE_KEY = "flexmeet_frontend_mock_state_v1";

function loadAuthSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

function saveAuthSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

function loadState(): FlexMeetStateSnapshot {
  if (typeof window === "undefined") {
    return createInitialSeed();
  }
  try {
    const raw = window.localStorage.getItem(MOCK_STATE_STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSeed();
      window.localStorage.setItem(MOCK_STATE_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw) as FlexMeetStateSnapshot;
  } catch {
    return createInitialSeed();
  }
}

function saveState(state: FlexMeetStateSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MOCK_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function randomDigits(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += Math.floor(Math.random() * 10).toString();
  }
  return out;
}

export class MockFlexMeetService implements FlexMeetService {
  async getSnapshot(): Promise<FlexMeetStateSnapshot> {
    const state = loadState();
    // Per-tab session: sessionStorage is isolated to this tab, so two tabs can
    // hold different accounts (admin in tab A, member in tab B) simultaneously.
    const tabSession = loadAuthSession();
    state.session = tabSession;
    return state;
  }

  async resetDemoData(): Promise<FlexMeetStateSnapshot> {
    const fresh = createInitialSeed();
    saveState(fresh);
    return fresh;
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const state = loadState();
    const email = dto.email.trim().toLowerCase();
    let user = state.users.find((u) => u.email.toLowerCase() === email);

    // Allow logging in with demo fallback for member if email contains admin vs member
    if (!user) {
      if (email.includes("admin") || email === "raka@flexbox.id") {
        user = state.users.find((u) => u.role === "admin");
      } else {
        user = state.users.find((u) => u.id === "usr-nara");
      }
    }

    if (!user) {
      throw new Error("Email atau kata sandi tidak valid.");
    }
    if (user.accountStatus === "suspended") {
      throw new Error(
        "Akun kamu sedang ditangguhkan. Hubungi admin FlexBox untuk mengaktifkan kembali."
      );
    }
    if (user.accountStatus === "invited") {
      throw new Error(
        "Akun belum diaktifkan. Gunakan tautan aktivasi dari admin terlebih dahulu."
      );
    }

    const session: AuthSession = {
      user,
      authenticatedAt: new Date().toISOString(),
    };
    state.session = session;
    saveAuthSession(session);
    saveState(state);
    return session;
  }

  async loginDemoAdmin(): Promise<AuthSession> {
    const state = loadState();
    const admin = state.users.find((u) => u.role === "admin")!;
    const session: AuthSession = {
      user: admin,
      authenticatedAt: new Date().toISOString(),
    };
    state.session = session;
    saveAuthSession(session);
    saveState(state);
    return session;
  }

  async loginDemoMember(): Promise<AuthSession> {
    const state = loadState();
    const member =
      state.users.find((u) => u.id === "usr-nara") ||
      state.users.find((u) => u.role === "member")!;
    const session: AuthSession = {
      user: member,
      authenticatedAt: new Date().toISOString(),
    };
    state.session = session;
    saveAuthSession(session);
    saveState(state);
    return session;
  }

  async activateAccount(dto: ActivateAccountDto): Promise<AuthSession> {
    const state = loadState();
    const email = dto.email.trim().toLowerCase();
    let user = state.users.find((u) => u.email.toLowerCase() === email);

    if (!user) {
      // Activate invited demo account or create active profile in mock mode
      user = state.users.find((u) => u.id === "usr-nara")!;
    } else {
      user.accountStatus = "active";
      user.updatedAt = new Date().toISOString();
    }

    const session: AuthSession = {
      user,
      authenticatedAt: new Date().toISOString(),
    };
    state.session = session;
    saveAuthSession(session);
    saveState(state);
    return session;
  }

  async logout(): Promise<void> {
    const state = loadState();
    state.session = null;
    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
    saveState(state);
  }

  private performCheckin(
    method: "qr" | "token",
    meetingId?: string,
    token?: string
  ): CheckinResult {
    const state = loadState();
    const activeUser =
      loadAuthSession()?.user || state.users.find((u) => u.id === "usr-nara")!;

    if (activeUser.accountStatus === "suspended") {
      throw new Error("SUSPENDED");
    }

    const session = meetingId
      ? state.attendanceSessions.find((s) => s.meetingId === meetingId)
      : state.attendanceSessions.find((s) => s.status === "open") ||
        state.attendanceSessions[0];

    if (!session || session.status !== "open") {
      throw new Error("SESSION_CLOSED");
    }

    const meeting = state.meetings.find((m) => m.id === session.meetingId);
    if (!meeting) {
      throw new Error("MEETING_NOT_FOUND");
    }

    if (!meeting.participantIds.includes(activeUser.id)) {
      throw new Error("NOT_PARTICIPANT");
    }

    if (method === "qr" && session.qrCodeValue !== token) throw new Error("QR_INVALID");
    if (method === "token") {
      const cleanToken = (token || "").replace(/\D/g, "");
      if (cleanToken === "60271904") {
        throw new Error("TOKEN_EXPIRED");
      }
      if (!session.backupToken || cleanToken !== session.backupToken) {
        throw new Error("TOKEN_INVALID");
      }
    }

    const existing = state.attendanceRecords.find(
      (r) =>
        r.meetingId === meeting.id &&
        r.userId === activeUser.id &&
        (r.status === "present" || r.status === "late")
    );
    if (existing) {
      throw new Error("ALREADY_CHECKED_IN");
    }

    const status = method === "qr" ? "present" : "late";
    const checkedInAt =
      method === "qr"
        ? "2026-12-05T09:08:00+07:00"
        : "2026-12-05T09:13:00+07:00";

    const record: AttendanceRecord = {
      id: uid("rec"),
      meetingId: meeting.id,
      userId: activeUser.id,
      status,
      checkinMethod: method,
      checkedInAt,
      recordedBy: null,
      adminNote: null,
      createdAt: checkedInAt,
      updatedAt: checkedInAt,
    };

    // Replace non-attended record if exists (unique per meeting_id + user_id)
    const existingIdx = state.attendanceRecords.findIndex(
      (r) => r.meetingId === meeting.id && r.userId === activeUser.id
    );
    if (existingIdx >= 0) {
      state.attendanceRecords[existingIdx] = record;
    } else {
      state.attendanceRecords.unshift(record);
    }

    saveState(state);

    const streak = calculateMemberStreak(
      activeUser.id,
      state.meetings,
      state.attendanceRecords
    );

    return {
      record,
      meeting,
      newStreak: streak.currentStreak,
    };
  }

  async checkinWithQr(dto: CheckinQrDto): Promise<CheckinResult> {
    if (!dto.qrCredential) {
      throw new Error("QR tidak terbaca.");
    }
    return this.performCheckin("qr", dto.meetingId, dto.qrCredential);
  }

  async checkinWithToken(dto: CheckinTokenDto): Promise<CheckinResult> {
    return this.performCheckin("token", dto.meetingId, dto.token);
  }

  async submitLeaveRequest(dto: SubmitLeaveRequestDto): Promise<LeaveRequest> {
    const state = loadState();
    const activeUser =
      loadAuthSession()?.user || state.users.find((u) => u.id === "usr-nara")!;
    const requestType = dto.requestType ?? "meeting";

    let meetingId: string | null = null;
    let startDate: string | null = null;
    let endDate: string | null = null;

    if (requestType === "period") {
      if (!dto.startDate || !dto.endDate) {
        throw new Error("Tanggal mulai dan selesai wajib diisi.");
      }
      startDate = dto.startDate;
      endDate = dto.endDate;
      const requiredMeetingIds = state.meetings
        .filter((m) => {
          if (m.status === "cancelled") return false;
          if (!m.participantIds.includes(activeUser.id)) return false;
          const date = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Jakarta",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date(m.startsAt));
          return date >= startDate! && date <= endDate!;
        })
        .map((m) => m.id);
      if (requiredMeetingIds.length === 0) {
        throw new Error("Kamu tidak memiliki pertemuan pada rentang tanggal tersebut.");
      }
      const alreadyCheckedIn = state.attendanceRecords.some(
        (r) =>
          requiredMeetingIds.includes(r.meetingId) &&
          r.userId === activeUser.id &&
          (r.status === "present" || r.status === "late")
      );
      if (alreadyCheckedIn) {
        throw new Error(
          "Kamu sudah tercatat check-in pada pertemuan di rentang ini sehingga tidak dapat mengajukan izin."
        );
      }
      const overlap = state.leaveRequests.some(
        (lr) =>
          lr.userId === activeUser.id &&
          lr.requestType === "period" &&
          (lr.status === "pending" || lr.status === "approved") &&
          lr.startDate! <= endDate! &&
          lr.endDate! >= startDate!
      );
      if (overlap) {
        throw new Error("Sudah ada pengajuan izin periode untuk rentang tanggal ini.");
      }
    } else {
      if (!dto.meetingId) {
        throw new Error("Pilih pertemuan terlebih dahulu.");
      }
      meetingId = dto.meetingId;
      const alreadyCheckedIn = state.attendanceRecords.some(
        (r) =>
          r.meetingId === meetingId &&
          r.userId === activeUser.id &&
          (r.status === "present" || r.status === "late")
      );
      if (alreadyCheckedIn) {
        throw new Error(
          "Kamu sudah tercatat check-in untuk pertemuan ini sehingga tidak dapat mengajukan izin."
        );
      }
    }

    const now = "2026-12-05T09:18:00+07:00";
    const existingIdx =
      requestType === "meeting"
        ? state.leaveRequests.findIndex(
            (lr) => lr.meetingId === meetingId && lr.userId === activeUser.id
          )
        : -1;

    const req: LeaveRequest = {
      id: existingIdx >= 0 ? state.leaveRequests[existingIdx].id : uid("lr"),
      requestType,
      meetingId,
      startDate,
      endDate,
      userId: activeUser.id,
      reason: dto.reason.trim(),
      description: dto.description?.trim() || null,
      evidenceName: dto.evidenceName || null,
      evidencePreviewUrl: dto.evidencePreviewUrl || null,
      status: "pending",
      reviewedBy: null,
      reviewedByName: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      state.leaveRequests[existingIdx] = req;
    } else {
      state.leaveRequests.unshift(req);
    }

    saveState(state);
    return req;
  }

  async withdrawLeaveRequest(requestId: string): Promise<LeaveRequest> {
    const state = loadState();
    const req = state.leaveRequests.find((r) => r.id === requestId);
    if (!req) throw new Error("Pengajuan izin tidak ditemukan.");
    req.status = "withdrawn";
    req.updatedAt = new Date().toISOString();
    saveState(state);
    return req;
  }

  async createMember(dto: CreateMemberDto): Promise<UserAccount> {
    const state = loadState();
    const email = dto.email.trim().toLowerCase();
    if (state.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error("Email tersebut sudah terdaftar pada akun lain.");
    }

    const now = new Date().toISOString();
    const isDirect = dto.provisionMode === "direct";
    const member: UserAccount = {
      id: uid("usr"),
      name: dto.name.trim(),
      email: dto.email.trim(),
      role: "member",
      memberCode: dto.memberCode?.trim() || null,
      accountStatus: isDirect ? "active" : "invited",
      initials: getInitials(dto.name),
      avatarUrl: null,
      createdAt: now,
      updatedAt: now,
    };

    // Place newly created member near top of list after admin
    state.users.splice(1, 0, member);

    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: loadAuthSession()?.user.id || "usr-admin-1",
      actorName: loadAuthSession()?.user.name || "Raka Wijaya",
      action: "member.created",
      entityType: "member",
      entityId: member.id,
      targetUserName: member.name,
      reason: isDirect
        ? "Akun anggota baru dibuat secara langsung dan sudah aktif."
        : "Akun anggota baru dibuat dan tautan aktivasi dikirim.",
      createdAt: now,
    });

    saveState(state);
    return member;
  }

  async updateMember(dto: UpdateMemberDto): Promise<UserAccount> {
    const state = loadState();
    const member = state.users.find((u) => u.id === dto.memberId);
    if (!member) throw new Error("Anggota tidak ditemukan.");

    member.name = dto.name.trim();
    member.email = dto.email.trim();
    member.memberCode = dto.memberCode?.trim() || null;
    member.initials = getInitials(member.name);
    member.updatedAt = new Date().toISOString();

    saveState(state);
    return member;
  }

  async setMemberStatus(
    memberId: string,
    status: "active" | "suspended"
  ): Promise<UserAccount> {
    const state = loadState();
    const member = state.users.find((u) => u.id === memberId);
    if (!member) throw new Error("Anggota tidak ditemukan.");

    member.accountStatus = status;
    member.updatedAt = new Date().toISOString();

    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: loadAuthSession()?.user.id || "usr-admin-1",
      actorName: loadAuthSession()?.user.name || "Raka Wijaya",
      action: status === "suspended" ? "member.suspended" : "member.reactivated",
      entityType: "member",
      entityId: member.id,
      targetUserName: member.name,
      reason:
        status === "suspended"
          ? "Akun ditangguhkan oleh admin."
          : "Akun diaktifkan kembali oleh admin.",
      createdAt: new Date().toISOString(),
    });

    saveState(state);
    return member;
  }

  async archiveMember(memberId: string, reason?: string): Promise<UserAccount> {
    const state = loadState();
    const member = state.users.find((u) => u.id === memberId);
    if (!member) throw new Error("Anggota tidak ditemukan.");
    member.accountStatus = "archived";
    member.archivedAt = new Date().toISOString();
    member.updatedAt = member.archivedAt;
    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: loadAuthSession()?.user.id || "usr-admin-1",
      actorName: loadAuthSession()?.user.name || "Raka Wijaya",
      action: "member.archived",
      entityType: "member",
      entityId: member.id,
      targetUserName: member.name,
      reason: reason || "Keanggotaan diarsipkan oleh admin.",
      createdAt: member.updatedAt,
    });
    saveState(state);
    return member;
  }

  async restoreMember(memberId: string, reason?: string): Promise<UserAccount> {
    const state = loadState();
    const member = state.users.find((u) => u.id === memberId);
    if (!member) throw new Error("Anggota tidak ditemukan.");
    member.accountStatus = "active";
    member.archivedAt = null;
    member.updatedAt = new Date().toISOString();
    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: loadAuthSession()?.user.id || "usr-admin-1",
      actorName: loadAuthSession()?.user.name || "Raka Wijaya",
      action: "member.unarchived",
      entityType: "member",
      entityId: member.id,
      targetUserName: member.name,
      reason: reason || "Keanggotaan dipulihkan dari arsip.",
      createdAt: member.updatedAt,
    });
    saveState(state);
    return member;
  }

  async deleteMember(memberId: string): Promise<void> {
    const state = loadState();
    const index = state.users.findIndex((u) => u.id === memberId);
    if (index < 0) throw new Error("Anggota tidak ditemukan.");
    const member = state.users[index];
    const hasHistory = state.attendanceRecords.some((row) => row.userId === memberId) ||
      state.leaveRequests.some((row) => row.userId === memberId) ||
      state.meetings.some((meeting) => meeting.participantIds.includes(memberId));
    if (hasHistory) throw new Error("Anggota memiliki histori dan harus diarsipkan.");
    state.users.splice(index, 1);
    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: loadAuthSession()?.user.id || "usr-admin-1",
      actorName: loadAuthSession()?.user.name || "Raka Wijaya",
      action: "member.deleted",
      entityType: "member",
      entityId: member.id,
      targetUserName: member.name,
      reason: "Anggota tanpa histori dihapus oleh admin.",
      createdAt: new Date().toISOString(),
    });
    saveState(state);
  }

  /**
   * Mode mock tidak menyimpan kata sandi (akun demo), jadi hanya mencatat
   * audit; kontraknya tetap `void` sama seperti implementasi HTTP.
   */
  async setMemberPassword(memberId: string): Promise<void> {
    const state = loadState();
    const member = state.users.find((u) => u.id === memberId);
    if (!member) throw new Error("Anggota tidak ditemukan.");

    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: loadAuthSession()?.user.id || "usr-admin-1",
      actorName: loadAuthSession()?.user.name || "Raka Wijaya",
      action: "member.password_reset",
      entityType: "member",
      entityId: member.id,
      targetUserName: member.name,
      reason: "Admin telah mereset kata sandi",
      createdAt: new Date().toISOString(),
    });

    saveState(state);
  }

  /**
   * Mode mock: avatar disimpan sebagai data URL langsung di state (tanpa
   * menyentuh filesystem). Validasi ukuran/MIME mengikuti aturan server.
   */
  async uploadMemberAvatar(
    memberId: string,
    dataUrl: string
  ): Promise<MemberAvatarResult> {
    const state = loadState();
    const member = state.users.find((u) => u.id === memberId);
    if (!member) throw new Error("Anggota tidak ditemukan.");

    const match = /^data:(image\/(?:jpeg|png|webp));base64,(.*)$/s.exec(dataUrl);
    if (!match) {
      throw new Error("Format foto harus JPEG, PNG, atau WebP.");
    }
    // Perkiraan ukuran hasil decode base64, sama dengan batas di server.
    if (Math.floor((match[2].length * 3) / 4) > 5 * 1024 * 1024) {
      throw new Error("Ukuran foto maksimal 5 MB.");
    }

    member.avatarUrl = dataUrl;
    member.updatedAt = new Date().toISOString();

    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: loadAuthSession()?.user.id || "usr-admin-1",
      actorName: loadAuthSession()?.user.name || "Raka Wijaya",
      action: "member.avatar_updated",
      entityType: "member",
      entityId: member.id,
      targetUserName: member.name,
      reason: "Foto avatar anggota diperbarui oleh admin.",
      createdAt: new Date().toISOString(),
    });

    saveState(state);
    return { avatarUrl: member.avatarUrl };
  }

  async removeMemberAvatar(memberId: string): Promise<MemberAvatarResult> {
    const state = loadState();
    const member = state.users.find((u) => u.id === memberId);
    if (!member) throw new Error("Anggota tidak ditemukan.");

    member.avatarUrl = null;
    member.updatedAt = new Date().toISOString();

    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: loadAuthSession()?.user.id || "usr-admin-1",
      actorName: loadAuthSession()?.user.name || "Raka Wijaya",
      action: "member.avatar_updated",
      entityType: "member",
      entityId: member.id,
      targetUserName: member.name,
      reason: "Foto avatar anggota dihapus oleh admin.",
      createdAt: new Date().toISOString(),
    });

    saveState(state);
    return { avatarUrl: null };
  }

  async createOneTimeMeeting(dto: CreateOneTimeMeetingDto): Promise<Meeting> {
    const state = loadState();
    const now = new Date().toISOString();
    const meeting: Meeting = {
      id: uid("mtg"),
      seriesId: null,
      recurrenceLabel: "Sekali",
      title: dto.title.trim(),
      description: dto.description?.trim() || "",
      location: dto.location?.trim() || "Ruang Diskusi A",
      startsAt: `${dto.date}T${dto.startTime}:00+07:00`,
      endsAt: `${dto.date}T${dto.endTime}:00+07:00`,
      checkinOpensAt: `${dto.date}T${dto.checkinOpenTime}:00+07:00`,
      checkinClosesAt: `${dto.date}T${dto.checkinCloseTime}:00+07:00`,
      lateAfter: `${dto.date}T${dto.lateAfterTime}:00+07:00`,
      countsForStreak: dto.countsForStreak,
      status: "scheduled",
      participantIds: dto.participantIds,
      createdBy: loadAuthSession()?.user.id || "usr-admin-1",
      createdAt: now,
    };

    state.meetings.push(meeting);
    state.attendanceSessions.push({
      id: uid("ses"),
      meetingId: meeting.id,
      status: "not_open",
      openedAt: null,
      closedAt: null,
      openedBy: null,
      closedBy: null,
      qrCodeValue: null,
      qrExpiresAt: null,
      backupToken: null,
      backupTokenVisible: false,
      backupTokenExpiresAt: null,
      checkinOpensAt: meeting.checkinOpensAt,
      checkinClosesAt: meeting.checkinClosesAt,
      lateAfter: meeting.lateAfter,
    });

    saveState(state);
    return meeting;
  }

  async createRecurringSeries(dto: CreateRecurringSeriesDto): Promise<{
    series: MeetingSeries;
    meetings: Meeting[];
  }> {
    const state = loadState();
    const now = new Date().toISOString();

    const series: MeetingSeries = {
      id: uid("ser"),
      title: dto.title.trim(),
      description: dto.description?.trim() || "",
      timezone: state.settings.timezone,
      recurrenceRule: {
        frequency: dto.frequency,
        interval: dto.interval,
        startDate: dto.startDate,
        endDate: dto.endDate,
      },
      defaultStartTime: dto.startTime,
      durationMinutes: 60,
      defaultCheckinLeadMinutes: state.settings.checkinLeadMinutes,
      defaultCheckinCloseMinutes: state.settings.checkinCloseMinutes,
      defaultLateAfterMinutes: state.settings.lateAfterMinutes,
      countsForStreak: dto.countsForStreak,
      status: "active",
      createdBy: loadAuthSession()?.user.id || "usr-admin-1",
      createdAt: now,
    };

    const occurrences = generateRecurringOccurrences({
      startDate: dto.startDate,
      endDate: dto.endDate,
      frequency: dto.frequency,
      interval: dto.interval,
      startTime: dto.startTime,
      endTime: dto.endTime,
      checkinOpenTime: dto.checkinOpenTime,
      checkinCloseTime: dto.checkinCloseTime,
      lateAfterTime: dto.lateAfterTime,
      participantCount: dto.participantIds.length,
      maxOccurrences: 8,
    });

    const createdMeetings: Meeting[] = occurrences.map((occ) => ({
      id: uid("mtg"),
      seriesId: series.id,
      recurrenceLabel: dto.frequency === "weekly" ? "Mingguan" : "Bulanan",
      title: dto.title.trim(),
      description: dto.description?.trim() || "",
      location: dto.location?.trim() || "Ruang Diskusi A",
      startsAt: occ.startsAtIso,
      endsAt: occ.endsAtIso,
      checkinOpensAt: occ.checkinOpensAtIso,
      checkinClosesAt: occ.checkinClosesAtIso,
      lateAfter: occ.lateAfterIso,
      countsForStreak: dto.countsForStreak,
      status: "scheduled",
      participantIds: dto.participantIds,
      createdBy: loadAuthSession()?.user.id || "usr-admin-1",
      createdAt: now,
    }));

    state.series.push(series);
    state.meetings.push(...createdMeetings);
    for (const m of createdMeetings) {
      state.attendanceSessions.push({
        id: uid("ses"),
        meetingId: m.id,
        status: "not_open",
        openedAt: null,
        closedAt: null,
        openedBy: null,
        closedBy: null,
        qrCodeValue: null,
        qrExpiresAt: null,
        backupToken: null,
        backupTokenVisible: false,
        backupTokenExpiresAt: null,
        checkinOpensAt: m.checkinOpensAt,
        checkinClosesAt: m.checkinClosesAt,
        lateAfter: m.lateAfter,
      });
    }

    saveState(state);
    return { series, meetings: createdMeetings };
  }

  async updateMeetingParticipants(
    meetingId: string,
    participantIds: string[]
  ): Promise<Meeting> {
    const state = loadState();
    const meeting = state.meetings.find((m) => m.id === meetingId);
    if (!meeting) throw new Error("Pertemuan tidak ditemukan.");
    meeting.participantIds = participantIds;
    saveState(state);
    return meeting;
  }

  async deleteMeeting(meetingId: string): Promise<void> {
    const state = loadState();
    const meeting = state.meetings.find((m) => m.id === meetingId);
    if (!meeting) throw new Error("Pertemuan tidak ditemukan.");
    const session = state.attendanceSessions.find((s) => s.meetingId === meetingId);
    if (session?.status === "open") {
      throw new Error("Tutup sesi absensi terlebih dahulu sebelum menghapus pertemuan.");
    }
    const hasRecords = state.attendanceRecords.some(
      (r) => r.meetingId === meetingId
    );
    if (hasRecords) {
      throw new Error(
        "Pertemuan memiliki riwayat kehadiran dan tidak dapat dihapus. Batalkan sebagai gantinya."
      );
    }
    state.meetings = state.meetings.filter((m) => m.id !== meetingId);
    state.attendanceSessions = state.attendanceSessions.filter(
      (s) => s.meetingId !== meetingId
    );
    saveState(state);
  }

  async cancelMeeting(meetingId: string): Promise<void> {
    const state = loadState();
    const meeting = state.meetings.find((m) => m.id === meetingId);
    if (!meeting) throw new Error("Pertemuan tidak ditemukan.");
    if (meeting.status === "completed") {
      throw new Error("Pertemuan yang sudah selesai tidak dapat dibatalkan.");
    }
    meeting.status = "cancelled";
    const session = state.attendanceSessions.find((s) => s.meetingId === meetingId);
    if (session) {
      session.status = "closed";
      session.closedAt = new Date().toISOString();
      session.qrCodeValue = null;
      session.qrExpiresAt = null;
      session.backupToken = null;
      session.backupTokenVisible = false;
    }
    saveState(state);
  }

  async openAttendanceSession(
    dto: OpenAttendanceSessionDto
  ): Promise<AttendanceSession> {
    const state = loadState();
    const meeting = state.meetings.find((m) => m.id === dto.meetingId);
    if (!meeting) throw new Error("Pertemuan tidak ditemukan.");

    const now = new Date().toISOString();
    meeting.status = "ongoing";
    meeting.checkinOpensAt = dto.checkinOpensAt;
    meeting.checkinClosesAt = dto.checkinClosesAt;
    meeting.lateAfter = dto.lateAfter;

    let session = state.attendanceSessions.find(
      (s) => s.meetingId === dto.meetingId
    );
    const qrSecret = `FLEXBOX-QR-${dto.meetingId.toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 8)
      .toUpperCase()}`;

    if (!session) {
      session = {
        id: uid("ses"),
        meetingId: dto.meetingId,
        status: "open",
        openedAt: now,
        closedAt: null,
        openedBy: loadAuthSession()?.user.id || "usr-admin-1",
        closedBy: null,
        qrCodeValue: qrSecret,
        qrExpiresAt: dto.qrExpiresAt,
        backupToken: "48271904",
        backupTokenVisible: false,
        backupTokenExpiresAt: dto.checkinClosesAt,
        checkinOpensAt: dto.checkinOpensAt,
        checkinClosesAt: dto.checkinClosesAt,
        lateAfter: dto.lateAfter,
      };
      state.attendanceSessions.push(session);
    } else {
      session.status = "open";
      session.openedAt = now;
      session.closedAt = null;
      session.openedBy = loadAuthSession()?.user.id || "usr-admin-1";
      session.qrCodeValue = qrSecret;
      session.qrExpiresAt = dto.qrExpiresAt;
      session.backupToken = session.backupToken || randomDigits(8);
      session.backupTokenVisible = false;
      session.backupTokenExpiresAt = dto.checkinClosesAt;
      session.checkinOpensAt = dto.checkinOpensAt;
      session.checkinClosesAt = dto.checkinClosesAt;
      session.lateAfter = dto.lateAfter;
    }

    saveState(state);
    return session;
  }

  async closeAttendanceSession(meetingId: string): Promise<AttendanceSession> {
    const state = loadState();
    const session = state.attendanceSessions.find(
      (s) => s.meetingId === meetingId
    );
    const meeting = state.meetings.find((m) => m.id === meetingId);
    if (!session || !meeting) throw new Error("Sesi absensi tidak ditemukan.");

    const now = new Date().toISOString();
    session.status = "closed";
    session.closedAt = now;
    session.closedBy = loadAuthSession()?.user.id || "usr-admin-1";
    session.qrCodeValue = null;
    session.backupToken = null;
    session.backupTokenVisible = false;
    meeting.status = "completed";

    // Finalize missing participants per PRD §6.7 (meeting-specific + overlapping period leaves)
    const meetingDateWib = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(meeting.startsAt));

    for (const userId of meeting.participantIds) {
      const hasRecord = state.attendanceRecords.some(
        (r) => r.meetingId === meetingId && r.userId === userId
      );
      if (hasRecord) continue;

      const matchingLeaves = state.leaveRequests.filter(
        (lr) =>
          lr.userId === userId &&
          (lr.status === "approved" || lr.status === "pending") &&
          (lr.meetingId === meetingId ||
            (lr.requestType === "period" &&
              Boolean(lr.startDate) &&
              Boolean(lr.endDate) &&
              lr.startDate! <= meetingDateWib &&
              lr.endDate! >= meetingDateWib))
      );
      const finalStatus = matchingLeaves.some((lr) => lr.status === "approved")
        ? "excused"
        : matchingLeaves.some((lr) => lr.status === "pending")
          ? "pending_review"
          : "absent";

      state.attendanceRecords.push({
        id: uid("rec"),
        meetingId,
        userId,
        status: finalStatus,
        checkinMethod: null,
        checkedInAt: null,
        recordedBy: loadAuthSession()?.user.id || "usr-admin-1",
        adminNote: "Penetapan otomatis saat sesi ditutup",
        createdAt: now,
        updatedAt: now,
      });
    }

    saveState(state);
    return session;
  }

  async regenerateSessionQr(meetingId: string): Promise<AttendanceSession> {
    const state = loadState();
    const session = state.attendanceSessions.find(
      (s) => s.meetingId === meetingId
    );
    if (!session || session.status !== "open") {
      throw new Error("Sesi belum dibuka.");
    }
    session.qrCodeValue = `FLEXBOX-QR-${meetingId.toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 8)
      .toUpperCase()}`;
    // Mirror the server: rotating the QR also rotates the backup token and
    // hides it until the admin explicitly reveals the new one.
    session.backupToken = randomDigits(state.settings.backupTokenLength);
    session.backupTokenVisible = false;
    saveState(state);
    return session;
  }

  async generateBackupToken(meetingId: string): Promise<AttendanceSession> {
    const state = loadState();
    const session = state.attendanceSessions.find(
      (s) => s.meetingId === meetingId
    );
    if (!session || session.status !== "open") {
      throw new Error("Sesi belum dibuka.");
    }
    session.backupToken =
      session.backupToken || randomDigits(state.settings.backupTokenLength);
    session.backupTokenVisible = true;
    saveState(state);
    return session;
  }

  async toggleBackupTokenVisibility(
    meetingId: string
  ): Promise<AttendanceSession> {
    const state = loadState();
    const session = state.attendanceSessions.find(
      (s) => s.meetingId === meetingId
    );
    if (!session) throw new Error("Sesi tidak ditemukan.");
    session.backupTokenVisible = !session.backupTokenVisible;
    saveState(state);
    return session;
  }

  async correctAttendance(
    dto: CorrectAttendanceDto
  ): Promise<AttendanceRecord> {
    const state = loadState();
    const rec = state.attendanceRecords.find((r) => r.id === dto.recordId);
    if (!rec) throw new Error("Catatan kehadiran tidak ditemukan.");

    const previousStatus = rec.status;
    const now = new Date().toISOString();
    rec.status = dto.status;
    rec.recordedBy = loadAuthSession()?.user.id || "usr-admin-1";
    rec.adminNote = dto.reason.trim();
    rec.updatedAt = now;

    const targetUser = state.users.find((u) => u.id === rec.userId);

    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: loadAuthSession()?.user.id || "usr-admin-1",
      actorName: loadAuthSession()?.user.name || "Raka Wijaya",
      action: "attendance.corrected",
      entityType: "attendance",
      entityId: rec.id,
      meetingId: rec.meetingId,
      targetUserName: targetUser?.name || "Anggota",
      previousStatus,
      newStatus: dto.status,
      methodLabel: "Koreksi manual",
      reason: dto.reason.trim(),
      createdAt: now,
    });

    saveState(state);
    return rec;
  }

  async reviewLeaveRequest(dto: ReviewLeaveRequestDto): Promise<LeaveRequest> {
    const state = loadState();
    const req = state.leaveRequests.find((r) => r.id === dto.requestId);
    if (!req) throw new Error("Pengajuan izin tidak ditemukan.");

    const actor = loadAuthSession()?.user || state.users[0];
    const now = "2026-12-05T09:30:00+07:00";

    req.status = dto.decision;
    req.reviewedBy = actor.id;
    req.reviewedByName = actor.name;
    req.reviewedAt = now;
    req.reviewNote = dto.reviewNote?.trim() || null;
    req.updatedAt = now;

    const periodMeetingIds =
      req.requestType === "period" && req.startDate && req.endDate
        ? state.meetings
            .filter((m) => {
              if (m.status === "cancelled") return false;
              if (!m.participantIds.includes(req.userId)) return false;
              const date = new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Jakarta",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }).format(new Date(m.startsAt));
              return date >= req.startDate! && date <= req.endDate!;
            })
            .map((m) => m.id)
        : req.meetingId
          ? [req.meetingId]
          : [];

    if (dto.decision === "approved") {
      for (const meetingId of periodMeetingIds) {
        const recIdx = state.attendanceRecords.findIndex(
          (r) => r.meetingId === meetingId && r.userId === req.userId
        );
        if (recIdx >= 0) {
          const status = state.attendanceRecords[recIdx].status;
          if (status === "present" || status === "late") continue;
          state.attendanceRecords[recIdx].status = "excused";
          state.attendanceRecords[recIdx].updatedAt = now;
        } else {
          state.attendanceRecords.push({
            id: uid("rec"),
            meetingId,
            userId: req.userId,
            status: "excused",
            checkinMethod: null,
            checkedInAt: null,
            recordedBy: actor.id,
            adminNote: req.reviewNote || "Izin disetujui",
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    } else if (dto.decision === "rejected") {
      for (const meetingId of periodMeetingIds) {
        const session = state.attendanceSessions.find(
          (s) => s.meetingId === meetingId
        );
        if (session?.status !== "closed") continue;
        const recIdx = state.attendanceRecords.findIndex(
          (r) => r.meetingId === meetingId && r.userId === req.userId
        );
        if (recIdx < 0) continue;
        const status = state.attendanceRecords[recIdx].status;
        if (status === "present" || status === "late") continue;
        state.attendanceRecords[recIdx].status = "absent";
        state.attendanceRecords[recIdx].updatedAt = now;
      }
    }

    const targetUser = state.users.find((u) => u.id === req.userId);
    state.auditLogs.unshift({
      id: uid("aud"),
      actorId: actor.id,
      actorName: actor.name,
      action:
        dto.decision === "approved"
          ? "permission.approved"
          : "permission.rejected",
      entityType: "permission",
      entityId: req.id,
      meetingId: req.meetingId ?? undefined,
      targetUserName: targetUser?.name || "Anggota",
      reason:
        req.reviewNote ||
        (dto.decision === "approved"
          ? "Pengajuan izin disetujui."
          : "Pengajuan izin ditolak."),
      createdAt: now,
    });

    saveState(state);
    return req;
  }

  }
