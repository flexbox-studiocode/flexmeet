"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FlexMeetStateSnapshot, MemberAvatarResult } from "@/lib/api/contracts";
import { flexMeetService, isMockMode } from "@/lib/api/service";
import { ApiError, classifyBootstrapError } from "@/lib/api/client";
import { createInitialSeed } from "@/mocks/seed";
import type {
  AttendanceRecord,
  AttendanceSession,
  AuthSession,
  CheckinResult,
  LeaveRequest,
  Meeting,
  MemberStreak,
  UserAccount,
} from "@/lib/types";
import { calculateMemberStreak } from "@/lib/streak";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
}

interface FlexMeetContextValue {
  state: FlexMeetStateSnapshot;
  hydrated: boolean;
  clockOffsetMs: number;
  bootstrapError: string | null;
  retryBootstrap: () => Promise<void>;
  currentUser: UserAccount | null;
  activeMeeting: Meeting | null;
  activeSession: AttendanceSession | null;
  memberStreak: MemberStreak | null;
  lastCheckinResult: CheckinResult | null;
  setLastCheckinResult: (res: CheckinResult | null) => void;
  toast: ToastMessage | null;
  showToast: (title: string, description?: string) => void;
  dismissToast: () => void;
  refresh: () => Promise<FlexMeetStateSnapshot | null>;

  // Auth actions
  login: (email: string, password: string) => Promise<AuthSession>;
  loginDemoAdmin: () => Promise<AuthSession>;
  loginDemoMember: () => Promise<AuthSession>;
  activateAccount: (
    email: string,
    password: string,
    token?: string
  ) => Promise<AuthSession>;
  logout: () => Promise<void>;

  // Member actions
  checkinWithQr: (
    qrCredential: string,
    meetingId?: string
  ) => Promise<CheckinResult>;
  checkinWithToken: (
    token: string,
    meetingId?: string
  ) => Promise<CheckinResult>;
  submitLeaveRequest: (input: {
    requestType?: "meeting" | "period";
    meetingId?: string;
    startDate?: string;
    endDate?: string;
    reason: string;
    description?: string;
    evidenceName?: string | null;
    evidencePreviewUrl?: string | null;
  }) => Promise<LeaveRequest>;
  withdrawLeaveRequest: (requestId: string) => Promise<LeaveRequest>;

  // Admin actions
  createMember: (input: {
    name: string;
    email: string;
    memberCode?: string;
    password?: string;
    provisionMode?: "invite" | "direct";
  }) => Promise<UserAccount>;
  updateMember: (input: {
    memberId: string;
    name: string;
    email: string;
    memberCode?: string;
  }) => Promise<UserAccount>;
  setMemberStatus: (
    memberId: string,
    status: "active" | "suspended"
  ) => Promise<UserAccount>;
  setMemberPassword: (memberId: string, password: string) => Promise<void>;
  uploadMemberAvatar: (
    memberId: string,
    dataUrl: string
  ) => Promise<MemberAvatarResult>;
  removeMemberAvatar: (memberId: string) => Promise<MemberAvatarResult>;
  createOneTimeMeeting: Parameters<
    typeof flexMeetService.createOneTimeMeeting
  >[0] extends infer P
    ? (dto: P) => Promise<Meeting>
    : never;
  createRecurringSeries: Parameters<
    typeof flexMeetService.createRecurringSeries
  >[0] extends infer P
    ? (dto: P) => Promise<{ meetings: Meeting[] }>
    : never;
  updateMeetingParticipants: (
    meetingId: string,
    participantIds: string[]
  ) => Promise<Meeting>;
  deleteMeeting: (meetingId: string) => Promise<void>;
  cancelMeeting: (meetingId: string) => Promise<void>;
  openAttendanceSession: Parameters<
    typeof flexMeetService.openAttendanceSession
  >[0] extends infer P
    ? (dto: P) => Promise<AttendanceSession>
    : never;
  closeAttendanceSession: (meetingId: string) => Promise<AttendanceSession>;
  regenerateSessionQr: (meetingId: string) => Promise<AttendanceSession>;
  generateBackupToken: (meetingId: string) => Promise<AttendanceSession>;
  toggleBackupTokenVisibility: (
    meetingId: string
  ) => Promise<AttendanceSession>;
  correctAttendance: Parameters<
    typeof flexMeetService.correctAttendance
  >[0] extends infer P
    ? (dto: P) => Promise<AttendanceRecord>
    : never;
  reviewLeaveRequest: Parameters<
    typeof flexMeetService.reviewLeaveRequest
  >[0] extends infer P
    ? (dto: P) => Promise<LeaveRequest>
    : never;
}

const FlexMeetContext = createContext<FlexMeetContextValue | null>(null);

const EMPTY_SNAPSHOT: FlexMeetStateSnapshot = {
  session: null,
  users: [],
  series: [],
  meetings: [],
  attendanceSessions: [],
  attendanceRecords: [],
  leaveRequests: [],
  auditLogs: [],
  settings: {
    timezone: "Asia/Jakarta (WIB)",
    checkinLeadMinutes: 5,
    checkinCloseMinutes: 20,
    lateAfterMinutes: 10,
    backupTokenLength: 8,
  },
};

export function FlexMeetProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FlexMeetStateSnapshot>(() =>
    isMockMode ? createInitialSeed() : EMPTY_SNAPSHOT
  );
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [lastCheckinResult, setLastCheckinResult] =
    useState<CheckinResult | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const refreshSeq = useRef(0);
  const hasSessionRef = useRef(false);
  hasSessionRef.current = Boolean(state.session?.user);

  const refresh = useCallback(async (): Promise<FlexMeetStateSnapshot | null> => {
    // Only the newest request may write state: a login-triggered refresh can
    // otherwise be clobbered by the slower 401 of the mount-time bootstrap.
    const seq = ++refreshSeq.current;
    try {
      const snap = await flexMeetService.getSnapshot();
      if (seq === refreshSeq.current) {
        setClockOffsetMs(snap.serverNow ? Date.parse(snap.serverNow) - Date.now() : 0);
        setState(snap);
        setBootstrapError(null);
      }
      return snap;
    } catch (err) {
      // A missing/expired session is an expected bootstrap outcome in HTTP
      // mode: clear the snapshot instead of leaking mock/demo data.
      if (isMockMode) throw err;
      if (seq === refreshSeq.current) {
        // Only a genuine server failure gets surfaced as an error state;
        // 401/403 is the normal "guest" outcome and must not look like a crash.
        const kind = classifyBootstrapError(err);
        if (kind === "guest" || !hasSessionRef.current) setState(EMPTY_SNAPSHOT);
        setBootstrapError(
          kind === "server" ? "Terjadi gangguan server saat memuat data." : null
        );
      }
      return null;
    }
  }, []);

  const handleUnauthorizedError = useCallback((err: unknown) => {
    if (isMockMode) return;
    if (err instanceof ApiError && err.status === 401) {
      ++refreshSeq.current;
      setState(EMPTY_SNAPSHOT);
      setBootstrapError(null);
    }
  }, []);

  const runAuthed = useCallback(
    async <T,>(operation: () => Promise<T>): Promise<T> => {
      try {
        return await operation();
      } catch (err) {
        handleUnauthorizedError(err);
        throw err;
      }
    },
    [handleUnauthorizedError]
  );

  const retryBootstrap = useCallback(async () => {
    await refresh();
  }, [refresh]);

  useEffect(() => {
    void refresh()
      .catch(() => {})
      .finally(() => setHydrated(true));
  }, [refresh]);

  const showToast = useCallback((title: string, description?: string) => {
    const id = String(Date.now());
    setToast({ id, title, description });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const currentUser = state.session?.user ?? null;

  const activeSession = useMemo(() => {
    const now = state.serverNow && Date.parse(state.serverNow);
    const open = state.attendanceSessions.filter(s => s.status === "open");
    const joined = new Set(state.attendanceRecords.filter(r =>
      r.userId === currentUser?.id && (r.status === "present" || r.status === "late")
    ).map(r => r.meetingId));
    const ready = open.filter(s => !now || (Date.parse(s.checkinOpensAt) <= now && now < Date.parse(s.checkinClosesAt)));
    return ready.find(s => !joined.has(s.meetingId)) ?? ready[0] ?? open[0] ?? null;
  }, [state.attendanceSessions, state.attendanceRecords, state.serverNow, currentUser?.id]);

  // One refresh loop per authenticated tab. Polling never determines the deadline.
  useEffect(() => {
    if (isMockMode || !currentUser) return;
    let timer: number;
    let stopped = false;
    let loading = false;
    const schedule = () => {
      const now = Date.now() + clockOffsetMs;
      let delay = activeSession ? 10_000 : 30_000;
      for (const meeting of state.meetings) {
        if (meeting.status !== "scheduled" && meeting.status !== "ongoing") continue;
        for (const time of [meeting.checkinOpensAt, meeting.checkinClosesAt, meeting.endsAt]) {
          const remaining = Date.parse(time) - now;
          if (remaining > 0) delay = Math.min(delay, remaining + 100);
        }
      }
      timer = window.setTimeout(sync, delay);
    };
    const sync = async () => {
      if (loading || stopped) return;
      window.clearTimeout(timer);
      if (document.hidden) return;
      loading = true;
      try { await refresh(); } finally {
        loading = false;
        if (!stopped) schedule();
      }
    };
    schedule();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [currentUser, clockOffsetMs, activeSession, refresh, state.meetings]);

  const activeMeeting = useMemo(() => {
    if (activeSession) {
      const m = state.meetings.find((mt) => mt.id === activeSession.meetingId);
      if (m) return m;
    }
    // Fall back to the most recently touched session's meeting so closing the
    // active session keeps the admin on that meeting (results view) instead of
    // jumping to an unrelated scheduled meeting.
    const stamp = (s: { openedAt: string | null; closedAt: string | null }) =>
      new Date(s.closedAt ?? s.openedAt ?? 0).getTime();
    const latest = [...state.attendanceSessions].sort(
      (a, b) => stamp(b) - stamp(a)
    )[0];
    if (latest) {
      const m = state.meetings.find((mt) => mt.id === latest.meetingId);
      if (m) return m;
    }
    return (
      state.meetings.find((m) => m.status === "ongoing") ||
      state.meetings.find((m) => m.status === "scheduled") ||
      null
    );
  }, [activeSession, state.meetings, state.attendanceSessions]);

  const memberStreak = useMemo(() => {
    const uid = currentUser?.role === "member" ? currentUser.id : null;
    if (!uid) return null;
    return calculateMemberStreak(uid, state.meetings, state.attendanceRecords);
  }, [currentUser, state.meetings, state.attendanceRecords]);

  const value = useMemo<FlexMeetContextValue>(
    () => ({
      state,
      hydrated,
      clockOffsetMs,
      bootstrapError,
      retryBootstrap,
      currentUser,
      activeMeeting,
      activeSession,
      memberStreak,
      lastCheckinResult,
      setLastCheckinResult,
      toast,
      showToast,
      dismissToast,
      refresh,

      login: async (email, password) => {
        const res = await flexMeetService.login({ email, password });
        // Sign-in writes a tab-scoped bearer credential. Wait for the snapshot
        // authenticated by that credential before navigation; otherwise shells
        // can redirect using the guest state left by mount-time bootstrap.
        const snap = await refresh();
        if (!isMockMode && snap?.session?.user?.id !== res.user.id) {
          throw new Error("Sesi tidak dapat diverifikasi setelah masuk.");
        }
        return res;
      },
      loginDemoAdmin: async () => {
        const res = await flexMeetService.loginDemoAdmin();
        await refresh();
        return res;
      },
      loginDemoMember: async () => {
        const res = await flexMeetService.loginDemoMember();
        await refresh();
        return res;
      },
      activateAccount: async (email, password, token) => {
        const res = await flexMeetService.activateAccount({
          email,
          password,
          token,
        });
        const snap = await refresh();
        if (!isMockMode && !snap?.session?.user) {
          throw new Error(
            "Sesi tidak dapat diverifikasi setelah aktivasi akun."
          );
        }
        return res;
      },
      logout: async () => {
        await flexMeetService.logout();
        if (typeof window !== "undefined") {
          try {
            sessionStorage.removeItem("flexmeet_bearer_token_v1");
            sessionStorage.removeItem("flexmeet_auth_session_mock_v1");
          } catch {
            // ignore storage errors
          }
        }
        ++refreshSeq.current;
        setState(EMPTY_SNAPSHOT);
        setBootstrapError(null);
        setLastCheckinResult(null);
      },


      checkinWithQr: async (qrCredential, meetingId) =>
        runAuthed(async () => {
          const res = await flexMeetService.checkinWithQr({
            qrCredential,
            meetingId,
          });
          setLastCheckinResult(res);
          await refresh();
          return res;
        }),
      checkinWithToken: async (token, meetingId) =>
        runAuthed(async () => {
          const res = await flexMeetService.checkinWithToken({
            token,
            meetingId,
          });
          setLastCheckinResult(res);
          await refresh();
          return res;
        }),
      submitLeaveRequest: async (input) =>
        runAuthed(async () => {
          const res = await flexMeetService.submitLeaveRequest(input);
          await refresh();
          return res;
        }),
      withdrawLeaveRequest: async (requestId) =>
        runAuthed(async () => {
          const res = await flexMeetService.withdrawLeaveRequest(requestId);
          await refresh();
          return res;
        }),

      createMember: async (input) =>
        runAuthed(async () => {
          const res = await flexMeetService.createMember(input);
          await refresh();
          return res;
        }),
      updateMember: async (input) =>
        runAuthed(async () => {
          const res = await flexMeetService.updateMember(input);
          await refresh();
          return res;
        }),
      setMemberStatus: async (memberId, status) =>
        runAuthed(async () => {
          const res = await flexMeetService.setMemberStatus(memberId, status);
          await refresh();
          return res;
        }),
      setMemberPassword: async (memberId, password) =>
        runAuthed(async () => {
          await flexMeetService.setMemberPassword(memberId, password);
          await refresh();
        }),
      uploadMemberAvatar: async (memberId, dataUrl) =>
        runAuthed(async () => {
          const res = await flexMeetService.uploadMemberAvatar(
            memberId,
            dataUrl
          );
          await refresh();
          return res;
        }),
      removeMemberAvatar: async (memberId) =>
        runAuthed(async () => {
          const res = await flexMeetService.removeMemberAvatar(memberId);
          await refresh();
          return res;
        }),
      createOneTimeMeeting: async (dto) =>
        runAuthed(async () => {
          const res = await flexMeetService.createOneTimeMeeting(dto);
          await refresh();
          return res;
        }),
      createRecurringSeries: async (dto) =>
        runAuthed(async () => {
          const res = await flexMeetService.createRecurringSeries(dto);
          await refresh();
          return res;
        }),
      updateMeetingParticipants: async (meetingId, participantIds) =>
        runAuthed(async () => {
          const res = await flexMeetService.updateMeetingParticipants(
            meetingId,
            participantIds
          );
          await refresh();
          return res;
        }),
      deleteMeeting: async (meetingId) =>
        runAuthed(async () => {
          await flexMeetService.deleteMeeting(meetingId);
          await refresh();
        }),
      cancelMeeting: async (meetingId) =>
        runAuthed(async () => {
          await flexMeetService.cancelMeeting(meetingId);
          await refresh();
        }),
      openAttendanceSession: async (dto) =>
        runAuthed(async () => {
          const res = await flexMeetService.openAttendanceSession(dto);
          await refresh();
          return res;
        }),
      closeAttendanceSession: async (meetingId) =>
        runAuthed(async () => {
          const res = await flexMeetService.closeAttendanceSession(meetingId);
          await refresh();
          return res;
        }),
      regenerateSessionQr: async (meetingId) =>
        runAuthed(async () => {
          const res = await flexMeetService.regenerateSessionQr(meetingId);
          await refresh();
          return res;
        }),
      generateBackupToken: async (meetingId) =>
        runAuthed(async () => {
          const res = await flexMeetService.generateBackupToken(meetingId);
          await refresh();
          return res;
        }),
      toggleBackupTokenVisibility: async (meetingId) =>
        runAuthed(async () => {
          const res =
            await flexMeetService.toggleBackupTokenVisibility(meetingId);
          await refresh();
          return res;
        }),
      correctAttendance: async (dto) =>
        runAuthed(async () => {
          const res = await flexMeetService.correctAttendance(dto);
          await refresh();
          return res;
        }),
      reviewLeaveRequest: async (dto) =>
        runAuthed(async () => {
          const res = await flexMeetService.reviewLeaveRequest(dto);
          await refresh();
          return res;
        }),
    }),
    [
      state,
      hydrated,
      clockOffsetMs,
      bootstrapError,
      retryBootstrap,
      currentUser,
      activeMeeting,
      activeSession,
      memberStreak,
      lastCheckinResult,
      toast,
      showToast,
      dismissToast,
      refresh,
      runAuthed,
    ]
  );

  return (
    <FlexMeetContext.Provider value={value}>
      {currentUser && bootstrapError && (
        <div
          role="alert"
          className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-950 shadow-md"
        >
          <span>Data belum diperbarui.</span>
          <button
            type="button"
            className="font-bold underline cursor-pointer"
            onClick={retryBootstrap}
          >
            Coba lagi
          </button>
        </div>
      )}
      {children}
      {toast && (() => {
        const isError = /gagal|tidak|ditolak|kesalahan/i.test(toast.title);
        return (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-24 right-4 z-50 max-w-sm rounded-xl border px-4 py-3 shadow-lg lg:bottom-6 lg:right-6 ${
              isError
                ? "border-rose-200 bg-rose-50 text-rose-950"
                : "border-white/10 bg-fb-navy text-white"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 py-0.5">
                <p className="text-[13px] font-bold leading-snug">{toast.title}</p>
                {toast.description && (
                  <p
                    className={`mt-0.5 text-[12px] ${
                      isError ? "text-rose-800" : "text-fb-blue-light"
                    }`}
                  >
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={dismissToast}
                aria-label="Tutup notifikasi"
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base font-bold transition-colors cursor-pointer ${
                  isError
                    ? "text-rose-700 hover:bg-rose-100"
                    : "text-fb-blue-light hover:bg-white/10 hover:text-white"
                }`}
              >
                ×
              </button>
            </div>
          </div>
        );
      })()}
    </FlexMeetContext.Provider>
  );
}

export function useFlexMeet(): FlexMeetContextValue {
  const ctx = useContext(FlexMeetContext);
  if (!ctx) {
    throw new Error("useFlexMeet must be used inside FlexMeetProvider");
  }
  return ctx;
}
