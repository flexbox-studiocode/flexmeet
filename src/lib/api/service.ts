import type { FlexMeetService } from "./contracts";
import { MockFlexMeetService } from "../../mocks/mockService";
import { apiRequest } from "./client";

/**
 * Production HTTP implementation delegating to Next.js API endpoints.
 * Enabled automatically when NEXT_PUBLIC_USE_MOCK_API=false.
 */
class HttpFlexMeetService implements FlexMeetService {
  getSnapshot = () => apiRequest<Awaited<ReturnType<FlexMeetService["getSnapshot"]>>>("/bootstrap");
  resetDemoData = () => apiRequest<Awaited<ReturnType<FlexMeetService["resetDemoData"]>>>("/bootstrap");

  login = (dto: Parameters<FlexMeetService["login"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["login"]>>>("/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify(dto),
    });

  loginDemoAdmin = () =>
    apiRequest<Awaited<ReturnType<FlexMeetService["loginDemoAdmin"]>>>("/auth/demo/admin", {
      method: "POST",
    });

  loginDemoMember = () =>
    apiRequest<Awaited<ReturnType<FlexMeetService["loginDemoMember"]>>>("/auth/demo/member", {
      method: "POST",
    });

  activateAccount = (dto: Parameters<FlexMeetService["activateAccount"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["activateAccount"]>>>("/auth/activate", {
      method: "POST",
      body: JSON.stringify(dto),
    });

  logout = () =>
    apiRequest<void>("/auth/sign-out", { method: "POST" });

  checkinWithQr = (dto: Parameters<FlexMeetService["checkinWithQr"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["checkinWithQr"]>>>("/attendance/check-in/qr", {
      method: "POST",
      body: JSON.stringify(dto),
    });

  checkinWithToken = (dto: Parameters<FlexMeetService["checkinWithToken"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["checkinWithToken"]>>>("/attendance/check-in/token", {
      method: "POST",
      body: JSON.stringify(dto),
    });

  submitLeaveRequest = (dto: Parameters<FlexMeetService["submitLeaveRequest"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["submitLeaveRequest"]>>>("/permissions", {
      method: "POST",
      body: JSON.stringify(dto),
    });

  withdrawLeaveRequest = (requestId: string) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["withdrawLeaveRequest"]>>>(
      `/permissions/${requestId}/withdraw`,
      { method: "POST" }
    );

  createMember = (dto: Parameters<FlexMeetService["createMember"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["createMember"]>>>("/admin/members", {
      method: "POST",
      body: JSON.stringify(dto),
    });

  updateMember = (dto: Parameters<FlexMeetService["updateMember"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["updateMember"]>>>(
      `/admin/members/${dto.memberId}`,
      { method: "PATCH", body: JSON.stringify(dto) }
    );

  setMemberStatus = (memberId: string, status: "active" | "suspended") =>
    apiRequest<Awaited<ReturnType<FlexMeetService["setMemberStatus"]>>>(
      `/admin/members/${memberId}/status`,
      { method: "PATCH", body: JSON.stringify({ status }) }
    );

  archiveMember = (memberId: string, reason?: string) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["archiveMember"]>>>(
      `/admin/members/${memberId}/archive`,
      { method: "POST", body: JSON.stringify({ archived: true, reason }) }
    );

  restoreMember = (memberId: string, reason?: string) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["restoreMember"]>>>(
      `/admin/members/${memberId}/archive`,
      { method: "POST", body: JSON.stringify({ archived: false, reason }) }
    );

  deleteMember = (memberId: string) =>
    apiRequest<void>(`/admin/members/${memberId}/delete`, { method: "DELETE" });

  setMemberPassword = (memberId: string, password: string) =>
    apiRequest<void>(`/admin/members/${memberId}/password`, {
      method: "POST",
      body: JSON.stringify({ password }),
    });

  uploadMemberAvatar = (memberId: string, dataUrl: string) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["uploadMemberAvatar"]>>>(
      `/admin/members/${memberId}/avatar`,
      { method: "PUT", body: JSON.stringify({ dataUrl }) }
    );

  removeMemberAvatar = (memberId: string) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["removeMemberAvatar"]>>>(
      `/admin/members/${memberId}/avatar`,
      { method: "DELETE" }
    );

  createOneTimeMeeting = (dto: Parameters<FlexMeetService["createOneTimeMeeting"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["createOneTimeMeeting"]>>>("/admin/meetings", {
      method: "POST",
      body: JSON.stringify(dto),
    });

  createRecurringSeries = (dto: Parameters<FlexMeetService["createRecurringSeries"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["createRecurringSeries"]>>>(
      "/admin/meeting-series",
      { method: "POST", body: JSON.stringify(dto) }
    );

  updateMeetingParticipants = (meetingId: string, participantIds: string[]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["updateMeetingParticipants"]>>>(
      `/admin/meetings/${meetingId}/participants`,
      { method: "PUT", body: JSON.stringify({ participantIds }) }
    );

  deleteMeeting = (meetingId: string) =>
    apiRequest<void>(`/admin/meetings/${meetingId}`, { method: "DELETE" });

  cancelMeeting = (meetingId: string) =>
    apiRequest<void>(`/admin/meetings/${meetingId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "cancelled" }),
    });

  openAttendanceSession = (dto: Parameters<FlexMeetService["openAttendanceSession"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["openAttendanceSession"]>>>(
      `/admin/meetings/${dto.meetingId}/session/open`,
      { method: "POST", body: JSON.stringify(dto) }
    );

  closeAttendanceSession = (meetingId: string) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["closeAttendanceSession"]>>>(
      `/admin/meetings/${meetingId}/session/close`,
      { method: "POST" }
    );

  regenerateSessionQr = (meetingId: string) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["regenerateSessionQr"]>>>(
      `/admin/meetings/${meetingId}/session/qr/regenerate`,
      { method: "POST" }
    );

  generateBackupToken = (meetingId: string) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["generateBackupToken"]>>>(
      `/admin/meetings/${meetingId}/session/token`,
      { method: "POST" }
    );

  toggleBackupTokenVisibility = (meetingId: string) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["toggleBackupTokenVisibility"]>>>(
      `/admin/meetings/${meetingId}/session/token/visibility`,
      { method: "POST" }
    );

  correctAttendance = (dto: Parameters<FlexMeetService["correctAttendance"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["correctAttendance"]>>>(
      `/admin/attendance/${dto.recordId}/correct`,
      { method: "POST", body: JSON.stringify(dto) }
    );

  reviewLeaveRequest = (dto: Parameters<FlexMeetService["reviewLeaveRequest"]>[0]) =>
    apiRequest<Awaited<ReturnType<FlexMeetService["reviewLeaveRequest"]>>>(
      `/admin/permissions/${dto.requestId}/review`,
      { method: "POST", body: JSON.stringify(dto) }
    );

  }

const useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";

export const isMockMode = useMock;

export const flexMeetService: FlexMeetService = useMock
  ? new MockFlexMeetService()
  : new HttpFlexMeetService();
