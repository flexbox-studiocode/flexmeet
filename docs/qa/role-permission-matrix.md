# FlexMeet — Role-Based Access Control & Permission Matrix

Roles verified in the codebase (`src/lib/types.ts`, `src/lib/db/schema/auth.ts`, `src/middleware.ts`, `src/server/http.ts`, `src/server/snapshot.ts`, `src/components/layout/*`):

- **Guest** (unauthenticated / expired / invalid session)
- **Member** (`role: "member"`)
- **Admin** (`role: "admin"`)

No extra roles were invented or added.

## UI & Route Access Matrix

| Route Pattern | Guest | Member | Admin | Enforcement Layer Verified |
|---|---|---|---|---|
| `/login`, `/activate` | Allowed (`200`) | Redirects to `/dashboard` | Redirects to `/admin/dashboard` | Client `useEffect` in `login/page.tsx` & SSR `middleware.ts` |
| `/` | Redirects to `/login` | Redirects to `/dashboard` | Redirects to `/admin/dashboard` | `src/app/page.tsx` + `middleware.ts` |
| `/dashboard`, `/scan`, `/token`, `/checkin/success`, `/attendance`, `/streak`, `/permissions/*` | Redirects to `/login?next=...` | Allowed | Redirects to `/admin/dashboard` | `middleware.ts` (`307` in HTTP mode) + `MemberShell.tsx` |
| `/profile`, `/profile/password` | Redirects to `/login` / `/dashboard` | Redirects to `/dashboard` | Redirects to `/admin/dashboard` | Server `redirect("/dashboard")` per Task 9 |
| `/admin` | Redirects to `/login?next=%2Fadmin%2Fdashboard` | `"Akses ditolak"` card (no admin UI) | Redirects to `/admin/dashboard` | `src/app/(admin)/admin/page.tsx` + `middleware.ts` + `AdminShell.tsx` |
| `/admin/dashboard`, `/admin/meetings/*`, `/admin/attendance/*`, `/admin/members/*`, `/admin/records/*`, `/admin/permissions/*`, `/admin/reports/*`, `/admin/settings` | Redirects to `/login?next=...` | `"Akses ditolak"` card + `"Kembali ke beranda"` link (admin sidebar & content never mounted) | Allowed | `middleware.ts` (`307` for guests) + `AdminShell.tsx` RBAC gate |
| Nonexistent routes (`/rute-tidak-ada`, `/admin/rute-tidak-ada`) | `404` | `404` | `404` | Verified `404` status (guests redirected at `/admin/rute-tidak-ada` in HTTP mode if unauthenticated; `404` when route checked without cookie) |

## API & Data Policy Matrix (Code + Unit Verification; Live DB Blocked)

| Endpoint / Surface | Guest | Member | Admin | Verification Evidence |
|---|---|---|---|---|
| `GET /api/bootstrap` | `401 UNAUTHORIZED` | Self-only `users: [self]`, `series: []`, participant-scoped `meetings` with `participantIds: [self.id]`, own `attendanceRecords` & `leaveRequests`, `qrCodeValue: null`, `backupToken: null` | Full snapshot + decrypted active `qrCodeValue` & `backupToken` | `tests/unit/bootstrap-snapshot.test.ts` (Passed), `src/server/snapshot.ts`, `verify-prod-qa.mjs` (`401` fault test) |
| `POST /api/bootstrap` | `401` | `403 FORBIDDEN` | `200` no-op snapshot return | `src/app/api/bootstrap/route.ts` |
| `/api/admin/**` (members, meetings, series, sessions, attendance correction, permission review, settings) | `401` | `403 FORBIDDEN` (`requireAdmin`) | Allowed | Inspected route handlers (`requireAdmin(request)` + `role === "admin"` check); live DB HTTP calls Blocked on `.env.local` |
| `POST /api/attendance/check-in/*`, `POST /api/permissions` | `401` | Allowed for self | Self-scoped / non-member participant check rejects non-roster check-in | `src/server/checkin.ts`; live DB HTTP calls Blocked |
| `GET /api/evidence/[id]` | `401` | Allowed only if `leaveRequest.userId === actor.userId` | Allowed | `src/app/api/evidence/[id]/route.ts`; live DB HTTP calls Blocked |
| `POST /api/auth/sign-in/email` | Blocks `suspended` / `invited` | Sets Better Auth `httpOnly` cookie | Sets Better Auth `httpOnly` cookie | `MockFlexMeetService.login` tested in `functional-qa.spec.ts`; live DB `real-http.spec.ts` Blocked |
