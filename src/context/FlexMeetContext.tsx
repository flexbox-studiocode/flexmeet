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
  SystemSettings,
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
    meetingId: string;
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
  updateSettings: (settings: SystemSettings) => Promise<SystemSettings>;
}

const FlexMeetContext = createContext<FlexMeetContextValue | null>(null);

const AUTH_SYNC_STORAGE_KEY = "flexmeet_auth_sync_v1";
const MOCK_STATE_STORAGE_KEY = "flexmeet_frontend_mock_state_v1";

function notifyAuthSync(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTH_SYNC_STORAGE_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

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
        setState(snap);
        setBootstrapError(null);
      }
      return snap;
    } catch (err) {
      // A missing/expired session is an expected bootstrap outcome in HTTP
      // mode: clear the snapshot instead of leaking mock/demo data.
      if (isMockMode) throw err;
      if (seq === refreshSeq.current) {
        setState(EMPTY_SNAPSHOT);
        // Only a genuine server failure gets surfaced as an error state;
        // 401/403 is the normal "guest" outcome and must not look like a crash.
        const kind = classifyBootstrapError(err);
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
      notifyAuthSync();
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

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === AUTH_SYNC_STORAGE_KEY ||
        (isMockMode && event.key === MOCK_STATE_STORAGE_KEY)
      ) {
        void refresh().catch(() => {});
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refresh]);

  useEffect(() => {
    if (isMockMode || typeof document === "undefined") return;
    const onVisibility = () => {
      if (document.visibilityState === "visible" && hasSessionRef.current) {
        void refresh().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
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
    return state.attendanceSessions.find((s) => s.status === "open") || null;
  }, [state.attendanceSessions]);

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
        const snap = await refresh();
        if (!isMockMode && !snap?.session?.user) {
          throw new Error(
            "Sesi tidak dapat diverifikasi setelah masuk. Pastikan cookie diizinkan lalu coba lagi."
          );
        }
        notifyAuthSync();
        return res;
      },
      loginDemoAdmin: async () => {
        const res = await flexMeetService.loginDemoAdmin();
        const snap = await refresh();
        if (!isMockMode && !snap?.session?.user) {
          throw new Error(
            "Sesi admin tidak dapat diverifikasi setelah masuk."
          );
        }
        notifyAuthSync();
        return res;
      },
      loginDemoMember: async () => {
        const res = await flexMeetService.loginDemoMember();
        const snap = await refresh();
        if (!isMockMode && !snap?.session?.user) {
          throw new Error(
            "Sesi anggota tidak dapat diverifikasi setelah masuk."
          );
        }
        notifyAuthSync();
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
        notifyAuthSync();
        return res;
      },
      logout: async () => {
        try {
          await flexMeetService.logout();
        } finally {
          if (isMockMode) {
            await refresh().catch(() => {});
          } else {
            ++refreshSeq.current;
            setState(EMPTY_SNAPSHOT);
            setBootstrapError(null);
          }
          setLastCheckinResult(null);
          notifyAuthSync();
        }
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
      updateSettings: async (settings) =>
        runAuthed(async () => {
          const res = await flexMeetService.updateSettings(settings);
          await refresh();
          return res;
        }),
    }),
    [
      state,
      hydrated,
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
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-4 z-50 max-w-sm rounded-[12px] border border-[#d8e2f2] bg-[#183a71] px-4 py-3 text-white shadow-lg md:bottom-6 md:right-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-bold leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-[12px] text-[#bedaff]">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Tutup notifikasi"
              className="text-xs font-bold text-[#bedaff] hover:text-white"
            >
              ×
            </button>
          </div>
        </div>
      )}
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
