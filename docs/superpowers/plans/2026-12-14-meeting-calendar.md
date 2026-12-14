# Meeting Creation + WIB Calendar Implementation Plan

> **For agentic workers:** Use `executing-plans` (native) to implement task-by-task. Steps use checkbox syntax.

**Goal:** Make admin meeting creation reliable, report the verified root-cause evidence, and enforce Asia/Jakarta calendar rules in UI + API.

**Architecture:** Pure date helpers in `src/lib/datetime.ts` shared by client and server; server routes keep `requireAdmin` and add validation; the new-meeting page derives its default date from WIB, blocks past dates, and maps API errors inline. Regression coverage is unit + real-HTTP Playwright + existing PostgreSQL integration suite.

**Tech Stack:** Next.js App Router, TypeScript, Vitest, Playwright, Drizzle/PostgreSQL, Better Auth.

**Spec:** `docs/superpowers/specs/2026-12-14-meeting-calendar-design.md`

## Global Constraints

- Do not weaken `requireAdmin` or remove backend validation.
- Timezone: `Asia/Jakarta`; past-date code `PAST_DATE_NOT_ALLOWED` (HTTP 422).
- No new dependencies, no schema/migration changes, no deployment.
- Keep unrelated local changes (`.env.local`, `package-lock.json`, `scripts/seed.ts`, untracked setup script).

## Review Focus

- A browser in a non-WIB timezone must not prefill yesterday/tomorrow.
- Requests made just before/after WIB midnight or UTC midnight must agree with UI.
- Recurring end date before start date must not create occurrences.
- A member/guest must never insert a meeting.
- Failed submits must keep the typed values and stay on the page.

---

### Task 1: WIB date helpers + tests

**Files:** Create `src/lib/datetime.ts`, `tests/unit/datetime.test.ts`.

**Interfaces (Produces):**
- `WIB_TIME_ZONE = "Asia/Jakarta"`
- `jakartaTodayIso(now?: Date): string`
- `isPastJakartaDate(dateStr: string, now?: Date): boolean`
- `isValidCalendarDate(dateStr: string): boolean`

- [ ] Step 1: Write failing tests for UTC/WIB midnight boundaries, month/year rollover, valid/invalid dates.
- [ ] Step 2: Run `npx vitest run tests/unit/datetime.test.ts` → FAIL (missing module).
- [ ] Step 3: Implement helpers using `Intl.DateTimeFormat` with `timeZone: "Asia/Jakarta"`; no `new Date(string)` local parsing.
- [ ] Step 4: Run the test → PASS.

### Task 2: Client error mapping + tests

**Files:** Modify `src/lib/api/client.ts`; create `tests/unit/api-client.test.ts`.

**Interfaces (Produces):** `apiErrorMessage(err: unknown): string` mapping 401/403/409/422/429/5xx per spec copy.

- [ ] Step 1: Write failing tests for each status and plain-Error fallback.
- [ ] Step 2: Run → FAIL.
- [ ] Step 3: Implement mapping; keep 422 server message.
- [ ] Step 4: Run → PASS.

### Task 3: Backend date/time validation

**Files:** Modify `src/server/errors.ts`, `src/server/time.ts`, `src/app/api/admin/meetings/route.ts`, `src/app/api/admin/meeting-series/route.ts`.

**Interfaces (Produces):**
- `Errors.pastDate(): AppError` → `PAST_DATE_NOT_ALLOWED`, 422.
- `assertMeetingTimes({startsAt, endsAt, checkinOpensAt, checkinClosesAt, lateAfter}): void`.
- Both POST routes reject past/invalid dates and invalid ranges before any insert.

- [ ] Step 1: Add helpers + route guards.
- [ ] Step 2: `npm run typecheck` passes; existing unit tests pass.
- [ ] Step 3: curl: past date → 422 `PAST_DATE_NOT_ALLOWED`; today → 201.
- [ ] Step 4: Recurring with end < start → 422; admin 201 for today.

### Task 4: Meeting form UX (WIB default, past-date block, error handling)

**Files:** Modify `src/app/(admin)/admin/meetings/new/page.tsx`.

- [ ] Step 1: Default date `jakartaTodayIso()`, `min={today}`, end-date `min={date}`.
- [ ] Step 2: Validate past date client-side with clear message; recurring end ≥ start.
- [ ] Step 3: `catch` in `handleSubmitForm`/`handleSaveSeries`, `apiErrorMessage`, inline error, no redirect, values retained, saving flag reset.
- [ ] Step 4: Remove stale hardcoded dates from mode switch.

### Task 5: Session-staleness hardening

**Files:** Modify `src/context/FlexMeetContext.tsx`, `src/app/api/auth/sign-in/email/route.ts`.

- [ ] Step 1: Sequence `refresh()` results so an older 401 response cannot clobber a newer session.
- [ ] Step 2: Remove internal `debug` field from sign-in 401 body.
- [ ] Step 3: On meeting form 401/403, refresh session identity so the UI cannot keep showing a stale admin.

### Task 6: Regression tests (HTTP + PostgreSQL)

**Files:** Modify `tests/e2e-http/real-http.spec.ts`; document in `.docs/QA_REPORT.md`.

- [ ] Step 1: Add admin creates one-time meeting (today) → 201 and appears in bootstrap.
- [ ] Step 2: Past date → 422 code; recurring valid → 201; end<start → 422.
- [ ] Step 3: Member → 403, guest → 401, no insert.
- [ ] Step 4: Run `npm run test:e2e:http` with local credentials; verify rows in PostgreSQL.

### Task 7: Documentation + gates + commit

**Files:** `.docs/MEETING_CREATION_BUG_ANALYSIS.md`, `.docs/DATE_AND_TIME_RULES.md`, `.docs/QA_REPORT.md`, `.docs/DEVELOPMENT_PROGRESS.md`, `.docs/FRONTEND_API_CONTRACTS.md`, `.docs/LOCAL_DEVELOPMENT_SETUP.md`, `.docs/LOCAL_TEST_ACCOUNTS.md`.

- [ ] Step 1: Record verified evidence (403 not reproducible; browser + curl 201; stale date bug real).
- [ ] Step 2: Run `lint`, `typecheck`, `test`, `test:e2e`, `test:e2e:http`, `build`; record PASS/FAIL honestly.
- [ ] Step 3: `git status`/secret scan, commit milestone, confirm no deploy workflow, push `origin main`.
