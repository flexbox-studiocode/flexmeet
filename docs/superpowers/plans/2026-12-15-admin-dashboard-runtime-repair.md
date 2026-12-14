# Admin Dashboard Runtime Repair Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore Admin Dashboard and correct local backend configuration without losing data, weakening auth, or hiding errors.

**Architecture:** Repair stale Next output separately from product changes. Require explicit DB URLs, verify actual PostgreSQL before aligning docs/env, then harden provider/UI, dashboard metrics, and regression coverage.

**Tech Stack:** Next.js 15, React 19, TypeScript, Drizzle, PostgreSQL, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-15-admin-dashboard-runtime-repair-design.md`

## Global Constraints
- Keep `NEXT_PUBLIC_USE_MOCK_API=false`.
- No DB reset, truncate, drop, account deletion, migration-history rewrite, deployment, force push, or destructive Git command.
- Never print secrets, password, cookie, session token, or stack trace to browser.
- Preserve auth/authorization and database data.
- Add no dependency; do not upgrade major versions.
- Do not modify `.env.local` absent proof and explicit approval.
- Every implementation change must have focused regression verification.

## Review Focus
1. Missing URL or malformed DB URL must fail safely without leaking credential (test in Task 1).
2. Empty/expired session must remain 401 and not fabricate user (Task 3).
3. Unexpected bootstrap failure must remain retryable and not become unauthenticated fake state (Task 3).
4. Meeting without participants/attendance and empty DB must produce honest zero/empty UI (Task 4).
5. Admin error UI must not expose exception details and retry segment (Task 5).

---

### Task 1: Explicit and safe database configuration

**Files:**
- Modify: `src/lib/db/index.ts`
- Modify: `drizzle.config.ts`
- Create or modify: `tests/unit/db-config.test.ts`

**Interfaces:**
- `getDb(): Database` requires a nonempty `DATABASE_URL`; no fallback URL.
- Drizzle CLI requires explicit `MIGRATION_DATABASE_URL` or `DATABASE_URL`; no fallback URL.

- [ ] **Step 1: Write failing test** for absent/blank `DATABASE_URL` and assert error identifies required variable but not credentials.
- [ ] **Step 2: Run** `npm test -- tests/unit/db-config.test.ts`; expected failure because current fallback constructs client.
- [ ] **Step 3: Implement** explicit validation in `getDb()` before constructing postgres client. Remove hardcoded Drizzle fallback and fail with clear variable name.
- [ ] **Step 4: Run focused test and** `npm run typecheck`; expected PASS.
- [ ] **Step 5: Commit** `fix(db): require explicit database configuration` after reviewing scoped diff.

### Task 2: Audit and align local PostgreSQL profile

**Files:**
- Modify only after evidence: `.env.example`, `.docs/LOCAL_DEVELOPMENT_SETUP.md`, `.docs/QA_REPORT.md`
- Create/update: `.docs/ADMIN_DASHBOARD_500_ANALYSIS.md`

**Interfaces:**
- No schema changes. Read-only database identity/schema/migration/permissions checks first.

- [ ] **Step 1: Record** database endpoint metadata from env with secrets redacted; inspect listening services and connect using URLs without printing them.
- [ ] **Step 2: Verify** `current_database`, `current_user`, server port, role privileges, migration journal, and required tables. Do not seed or mutate data.
- [ ] **Step 3: Compare** proven DB facts with tracked migration schema and `.docs/LOCAL_DEVELOPMENT_SETUP.md`. If 5433 target is not available, do not silently retarget `.env.local`; record mismatch and ask user before changing it. If target is confirmed, update only template/docs after tests.
- [ ] **Step 4: Write** analysis report with facts, inference, verified root cause (stale `.next` route artifact), changes, and tests. No secrets.
- [ ] **Step 5: Commit** report/config docs only after verifying redaction and diff.

### Task 3: Provider and bootstrap failure states

**Files:**
- Modify: `src/context/FlexMeetContext.tsx`
- Modify: relevant `tests/unit/*` provider/service tests (locate existing pattern first)
- Test: new focused provider test if current framework allows without excessive scaffolding

**Interfaces:**
- `refresh()` remains `Promise<void>`; expose a bootstrap error/retry state through context only if UI needs it.
- 401 in real HTTP mode clears snapshot and represents guest; unexpected HTTP/server errors become recoverable error state.

- [ ] **Step 1: Add tests** for HTTP 401 guest state, unexpected 500 state, retry success, and absence of seeded users in real mode.
- [ ] **Step 2: Run** focused Vitest tests; expected failure for 500 currently treated identically to guest.
- [ ] **Step 3: Implement** minimal typed error state, retain empty snapshot, make retry call `refresh`, and prevent rejected bootstrap promise from leaving hydration incomplete. Keep mock behavior unchanged.
- [ ] **Step 4: Verify** focused tests plus `npm run typecheck`.
- [ ] **Step 5: Commit** `fix(runtime): handle bootstrap failures safely`.

### Task 4: Accurate dashboard metrics and empty states

**Files:**
- Modify: `src/app/(admin)/admin/dashboard/page.tsx`
- Modify/create: dashboard unit tests using current Vitest patterns

**Interfaces:**
- No new data source. Use existing `FlexMeetStateSnapshot` and meeting `participantIds`.

- [ ] **Step 1: Add tests** pinning no active meeting to zero, no completed records to 0%, and attendance to eligible participants/context.
- [ ] **Step 2: Run** focused tests and observe failure for fake values.
- [ ] **Step 3: Implement** removal of `24`/`83` defaults; scope attendance denominator and relevant records to meeting participants; show Indonesian no-active-meeting and no-schedule empty states. Keep Asia/Jakarta formatters.
- [ ] **Step 4: Verify** tests, lint, typecheck.
- [ ] **Step 5: Commit** `fix(admin): remove fabricated dashboard metrics`.

### Task 5: Admin loading/error/recovery UI

**Files:**
- Create: `src/app/(admin)/admin/loading.tsx`
- Create: `src/app/(admin)/admin/error.tsx`
- Modify: `src/components/layout/AdminShell.tsx`
- Modify: relevant UI tests

**Interfaces:**
- Error boundary follows Next route segment signature `{ error: Error & { digest?: string }; reset: () => void }` and is a client component.
- Admin shell consumes typed bootstrap status from Task 3; no stack trace displayed.

- [ ] **Step 1: Add tests** for visible Indonesian loading/error text, retry action, member/guest redirect behavior, and no error detail leak.
- [ ] **Step 2: Run** focused tests; expected failures before components are added.
- [ ] **Step 3: Implement** FlexBox-styled responsive loading/error views with retry; only redirect guest/member after hydration and show recoverable bootstrap failure instead of redirect loop.
- [ ] **Step 4: Verify** focused tests, lint, typecheck.
- [ ] **Step 5: Commit** `fix(admin): add dashboard recovery states`.

### Task 6: Bootstrap/snapshot API regression coverage

**Files:**
- Modify: `src/server/http.ts` only if tests reveal unsafe/unstructured failure
- Modify/create: bootstrap/snapshot integration tests
- Modify: `src/server/snapshot.ts` only for proven schema/serialization defect

**Interfaces:**
- `GET /api/bootstrap`: guest/invalid session 401 JSON; authenticated role snapshot; unexpected DB failure safe 500 JSON.

- [ ] **Step 1: Add tests** for guest 401, snapshot defaults/empty collections, safe DB failure response, and admin/member role-specific snapshot data.
- [ ] **Step 2: Run** focused tests and capture failures.
- [ ] **Step 3: Apply only evidence-backed fix**; do not make bootstrap public and do not fabricate demo records.
- [ ] **Step 4: Verify** tests; DB integration runs only after endpoint and schema are confirmed.
- [ ] **Step 5: Commit** `fix(snapshot): handle empty and failed bootstrap safely` if changes are needed; otherwise document no code change.

### Task 7: Rebuild local Next dev output safely

**Files:**
- Local-only generated output: `.next/` (never commit)

- [ ] **Step 1: Verify** PID 13323/13348 still belongs to this project and inspect current working tree.
- [ ] **Step 2: Stop only** verified project dev server, preserving terminal logs. No unrelated process termination.
- [ ] **Step 3: Remove only `.next/`**; leave `.data`, `node_modules`, and user data untouched.
- [ ] **Step 4: Restart** `npm run dev` on port 3000; if port ownership changed, stop and re-identify rather than killing process.
- [ ] **Step 5: Verify** `/`, `/login`, `/admin/dashboard`, `/api/bootstrap` statuses and inspect server output. Guest dashboard path must render application/loading or redirect behavior, never generic 500.

### Task 8: Full regression and reports

**Files:**
- Modify: `.docs/QA_REPORT.md`
- Modify: `.docs/DEVELOPMENT_PROGRESS.md`
- Modify: `.docs/LOCAL_DEVELOPMENT_SETUP.md`
- Modify: `.docs/ADMIN_DASHBOARD_500_ANALYSIS.md`

- [ ] **Step 1: Run** `npm run lint`.
- [ ] **Step 2: Run** `npm run typecheck`.
- [ ] **Step 3: Run** `npm test` and report DB integration skips honestly.
- [ ] **Step 4: Run** `npm run test:e2e`.
- [ ] **Step 5: Run** `npm run test:e2e:http`; require credentials only from existing environment, never print them. Report skipped if unavailable.
- [ ] **Step 6: Run** `npm run build`.
- [ ] **Step 7: Update reports** with PASS/FAIL/BLOCKED/SKIPPED per gate, DB identity (nonsecret), known issues, no deployment.
- [ ] **Step 8: Inspect** `git status`, full `git diff`, secret scan; commit scoped documentation/test/fix milestones. Do not push.

## Coverage check
- Root cause and dev output: Task 7.
- DB fallback and role/schema audit: Tasks 1–2.
- Provider/bootstrap/API: Tasks 3 and 6.
- Admin shell/error/loading: Task 5.
- Fake KPIs/empty state/participant scope/timezone: Task 4.
- Regression and all quality gates: Task 8.
- No changes to login, authorization contract, migration history, or real HTTP mode unless a failing regression proves defect.
