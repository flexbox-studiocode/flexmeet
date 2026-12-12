# Development Progress

Status of the local full-stack hardening work. No deployment was performed.

## Milestone 1 — UI/UX overhaul (desktop + mobile)

- `MemberShell`: desktop sidebar (brand, nav, streak card, account + logout) and
  mobile header/bottom nav split; desktop content no longer locked to 460px.
- `MemberHeader` hidden on desktop; `MemberBottomNav` mobile-only.
- Member dashboard: 12-column desktop grid (hero, KPI cards, recent-attendance
  table, next-meeting and CTA rail); mobile layout preserved.
- Member attendance: card list on mobile, real table on desktop.
- Leave form (`/permissions/new`): wide 3-column desktop layout, 2/1 field split.
- Login: single clean form (logo, "Masuk ke akun", email, password, submit,
  "Belum punya akses? Hubungi admin FlexBox."). All demo buttons removed.
- `PasswordInput` shared component with accessible eye/eye-off toggle
  (`aria-label` "Tampilkan/Sembunyikan kata sandi", `aria-pressed`), value
  preserved. Used on login, activate, change password.
- `AdminShell`: real date label (no hard-coded demo date), auth guard, no
  hard-coded demo admin fallback.

## Milestone 2 — Real backend integration

- `HttpFlexMeetService` is the default when `NEXT_PUBLIC_USE_MOCK_API=false`;
  `isMockMode` exported so the context does not seed mock data in HTTP mode.
- Fixed a real bug: Better Auth `signInEmail({returnHeaders:true})` returns the
  session cookie as a *response* header, so `getSession` saw no session. Added
  `cookieHeaderFromSetCookie` and applied it in sign-in, activation, and demo
  routes.
- Removed hard-coded demo user/meeting fallbacks (`usr-nara`, `mtg-dec05`, …)
  from member pages, admin attendance, and context.
- `activeMeeting` now falls back to the most recently touched session's meeting
  so closing a session shows its results instead of another meeting.
- Leave form defaults to the first meeting the member has not attended yet.

## Milestone 3 — Hardening

- `BETTER_AUTH_SECRET` fails fast in production (`src/lib/auth.ts`).
- Idempotent, local-only `db:seed:local` (see `.docs/LOCAL_TEST_ACCOUNTS.md`).
- `drizzle.config.ts` loads `.env.local` so `db:migrate` works without manual
  exports.
- Existing transactional check-in/close-session logic and rate limiting audited;
  no destructive schema edits (no migrations rewritten).

## Milestone 4 — QA

- `lint`, `typecheck`, `test` (unit + real PostgreSQL integration), `test:e2e`
  (mock), `test:e2e:http` (real HTTP), `build` all pass. See `.docs/QA_REPORT.md`.

## Database

- Local isolated cluster `.data/pg-local` on port 5433, database
  `flexmeet_local` (+ `flexmeet_test` for integration tests).
- Final state: exactly 5 users (1 admin, 4 members), default settings row, and
  zero meetings/series/participants/sessions/codes/attempts/records/leaves/
  streaks/audit logs.
