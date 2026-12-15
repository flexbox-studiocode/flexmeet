# Engineering Audit - FlexMeet

## Repository Status
- Branch: main, clean, origin/main up to date
- No uncommitted changes
- Dependencies: Next.js 15, React 19, Tailwind CSS 4, Better Auth, Drizzle ORM, PostgreSQL 18
- Test infrastructure: vitest (128 unit tests pass), playwright e2e, integration tests skipped (no DB configured locally)
- Database: PostgreSQL 16 running via Podman (lerd-postgres), flexmeet_db populated with test data

## Frontend Architecture
- Next.js 15 App Router
- Layouts: `(admin)/admin/layout.tsx`, `(auth)/layout.tsx`, `(member)/layout.tsx`
- Context: `FlexMeetProvider` in `src/context/FlexMeetContext.tsx` — holds all state, auth actions, service methods
- Shells: `AdminShell.tsx`, `MemberShell.tsx` — guard navigation, show login redirect when not authenticated
- Pages: auth (login, activate), admin dashboard/meetings/permissions/attendance, member dashboard/permissions/attendance/scan/token/profile

## Backend Architecture
- Better Auth for auth (email/password, sessions via Drizzle PostgreSQL adapter)
- API endpoints in `src/app/api/` — sign-in, sign-out, bootstrap, meetings, permissions, attendance, evidence
- Server services: `flexMeetService` in `src/lib/api/service.ts` — HttpFlexMeetService (real API) or MockFlexMeetService
- DB schema: 14 tables in `src/lib/db/schema/` — users, meetings, attendance_sessions, attendance_codes, leave_requests, attendance_records, meeting_participants, member_profiles, audit_logs, system_settings, member_streaks
- Serialization: `src/server/serialize.ts` — builds DTO snapshots for bootstrap
- Session management: `src/server/snapshot.ts` — load, `src/server/http.ts` — getActor, requireAdmin, requireActive

## Authentication Flow
1. Login: `/api/auth/sign-in/email` → Better Auth → session cookie set → client `login()` → `refresh()` → redirect
2. Bootstrap: `/api/bootstrap` → `loadSnapshot(actor)` → returns full FlexMeetStateSnapshot with session, users, meetings, attendanceSessions, attendanceRecords, leaveRequests
3. Logout: `/api/auth/sign-out` → Better Auth `signOut({returnHeaders:true})` → clears session cookie → NextResponse 200 empty body
4. Guard: AdminShell checks `hydrated && !currentUser` → redirect to `/login`; `!hydrated` → spinner; `!currentUser || !adminUser` → "Mengalihkan ke halaman masuk…"

## Known Issues (from Audit)
1. `apiRequest` unconditionally calls `res.json()` → `SyntaxError: Unexpected end of JSON input` on logout (sign-out returns 200 empty body)
2. `regenerateQr` only revokes QR code, not backup token (atomic transaction missing) — **fixed**: issue is now handled atomically in `src/server/sessions.ts`.
3. No QR export/download feature (PNG/JPG/PDF) — **fixed**: presentation page has download/regenerate/backup token actions.
4. Member permission list uses fallback `state.users.find((u) => u.id === "usr-nara")` when not member role
5. Leave request evidence preview works but admin/review path may have stale data
6. Leave review admin update has no transaction boundary — partial failure can leave data inconsistent
7. `createMeetingContent` initial `selectedIds` may freeze if component renders before bootstrap populates users — **fixed**: remove all hardcoded defaults; form starts empty; participant selection explicit via roster modal with search/select-all.
8. Login does not redirect immediately to dashboard — **fixed**: `FlexMeetContext.login()` now calls `refresh()` after sign-in to confirm session before navigation.
9. Application time format inconsistent — **fixed**: 24-hour HH:mm WIB standardized throughout; `type="time"` input; API validation with `isValidHhmm`; removal of all AM/PM; `HH:mm` from 00:00 to 23:59 only.
10. Meeting deletion not implemented — **fixed**: `DELETE /admin/meetings/[id]` (clean, no history) and `PATCH /admin/meetings/[id]` with `{status: "cancelled"}` (preserve history). UI action group per row: Hapus/Hapus bila tanpa riwayat, Batalkan bila sudah ada kehadiran.
11. Each meeting lacks dedicated QR presentation page — **fixed**: new route `/admin/meetings/[id]/presentation` with live status polling, attendance stats, fullscreen toggle, read-only after session close, QR regeneration gated to open sessions only.

## Bugs Priority
P0: #1 apiRequest empty response + logout, #3 QR export download, #4 member list fallback, #6 leave review transaction
P1: #2 regenerateQR+token atomic, #5 evidence sync, performance optimization, full admin/user E2E coverage
