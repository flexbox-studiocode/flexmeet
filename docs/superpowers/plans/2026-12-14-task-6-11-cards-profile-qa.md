# FlexMeet Task 6–11 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Selesaikan engine ekspor kartu, kartu identitas anggota, kartu streak, penghapusan profil mandiri, regresi QA, dan dokumentasi lokal.

**Architecture:** Satu scene model menjadi sumber layout untuk canvas dan SVG agar kartu identitas dan streak memakai engine sama. UI kartu memakai data bootstrap terotorisasi yang sudah ada; export berjalan hanya di browser. Route dan mutasi profil mandiri dihapus/ditolak server-side, sementara admin member management dipertahankan.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Canvas 2D, SVG, PDF browser-native, Better Auth, Drizzle, PostgreSQL, Vitest, Playwright.

**Spec:** Prompt pengguna Task 6–11, audit source dan `.docs/*` pada 2026-12-14.

## Global Constraints

- Kerja hanya local development dan QA; jangan deploy, ubah DNS, database production, migration production, email anggota, webhook production, atau hosting.
- Gunakan data member/streak nyata; tidak ada fallback bisnis palsu.
- Jangan tambah dependency jika platform atau dependency yang ada cukup.
- Semua mutasi tetap berotorisasi server-side.
- SVG tidak boleh memuat skrip atau external resource tidak aman.
- Dokumentasi dan komunikasi menggunakan Bahasa Indonesia.
- Jangan reset database lokal otomatis atau menghapus test existing.

## Review Focus

- Avatar URL gagal/CORS: kartu tetap bisa diekspor dengan inisial tanpa tainted canvas. Ditest Task 1 dan browser Task 6.
- Nama dan email panjang/karakter XML: canvas/SVG tidak overflow atau menyisipkan markup. Ditest Task 1 dan Task 2.
- Streak nol dan riwayat kosong: tampilkan nilai aktual `0` dan empty state. Ditest Task 4.
- Member mencoba profile/password API lama: server menolak, tanpa mengubah akun. Ditest Task 5.
- URL download dan SVG: object URL dicabut dan file tidak membawa secret. Ditest Task 1/Task 6.

---

### Task 1: Card Export Engine

**Files:**
- Create/modify: `src/lib/card/types.ts`, `src/lib/card/canvas.ts`, `src/lib/card/fonts.ts`, `src/lib/card/utils.ts`, `src/lib/card/export.ts`, `src/lib/card/scene.ts`
- Modify: `tests/unit/card-export.test.ts`

**Interfaces:**
- Produces: `createCardCanvas`, `drawScene`, `sceneToSvg`, `exportCard`, `downloadBlob`, `revokeExportUrl`, `buildSvgCard`, `validateCanvasDimensions`, `idCardFileName`, `streakCardFileName`.
- Consumes: browser Canvas/Blob/URL APIs only.

- [ ] Write failing tests for safe filename, invalid dimensions, every blob format, SVG vector text, PDF header/page dimensions, no external SVG resource, and URL revoke.
- [ ] Run `npx vitest run tests/unit/card-export.test.ts`; verify failing feature assertions.
- [ ] Implement minimum browser-only helpers and true vector scene/SVG renderer; canvas exports use PNG/JPEG/WebP/PDF blobs, PDF is valid one-page document.
- [ ] Run `npx vitest run tests/unit/card-export.test.ts`; verify PASS.
- [ ] Commit `feat(cards): implement reusable multi-format export engine` after diff and secret checks.

### Task 2: Member Identity Card

**Files:**
- Create: `src/components/members/MemberIdentityCard.tsx`, `src/components/members/MemberIdentityCardDialog.tsx`
- Modify: `src/app/(admin)/admin/members/page.tsx`, `src/app/(admin)/admin/members/[id]/page.tsx`
- Test: `tests/unit/member-identity-card.test.ts`, `tests/e2e/admin-members.spec.ts`

**Interfaces:**
- Consumes: `UserAccount`, card engine exports, `/api/members/:id/avatar` serialized `avatarUrl`.
- Produces: admin preview front/back, download PNG/JPEG/SVG/PDF and print actions.

- [ ] Write failing mapping/layout tests for actual name, email, member code, avatar/status and ID-1 dimensions.
- [ ] Run focused unit test; verify RED.
- [ ] Implement one reusable card scene for front/back; load avatar safely; SVG stays vector except optional embedded avatar; export PDF at `PDF_PAGE_ID1`.
- [ ] Add detail/list entrypoints, dialog, export controls, print stylesheet/window; avoid stale member state by passing selected member prop.
- [ ] Run unit and Playwright admin test; verify PASS or record environment blocker.
- [ ] Commit `feat(members): complete FlexBox member identity card`.

### Task 3: Streak Achievement Card

**Files:**
- Create: `src/components/streak/StreakAchievementCard.tsx`, `src/components/streak/StreakAchievementDialog.tsx`
- Modify: `src/app/(member)/streak/page.tsx`
- Test: `tests/unit/streak-achievement-card.test.ts`, `tests/e2e/flexmeet.spec.ts`

**Interfaces:**
- Consumes: `currentUser`, calculated `MemberStreak`, card engine.
- Produces: portrait 1080×1350, landscape 1920×1080, square 1080×1080 previews and PNG/JPEG/WebP/SVG/PDF/share actions.

- [ ] Write failing tests for zero, positive, longest > current, all dimensions and filenames.
- [ ] Run focused tests; verify RED.
- [ ] Remove fake streak/meeting fallback; retain only calculated member data and empty state.
- [ ] Implement responsive size-specific scenes, export actions, Web Share when present and download fallback on missing/failing share.
- [ ] Run unit and member Playwright test; verify PASS or record blocker.
- [ ] Commit `feat(streak): complete shareable streak achievement`.

### Task 4: Remove Member Self-Service Profile

**Files:**
- Modify/delete routes: `src/app/(member)/profile/page.tsx`, `src/app/(member)/profile/password/page.tsx`, `src/app/api/member/profile/route.ts`, `src/app/api/auth/change-password/route.ts`
- Modify: `src/components/layout/MemberShell.tsx`, `src/context/FlexMeetContext.tsx`, `src/lib/api/contracts.ts`, service clients/mocks only as required by removed API
- Test: `tests/unit/profile-policy.test.ts`, integration and E2E tests

**Interfaces:**
- Consumes: existing admin member update/reset endpoints.
- Produces: profile legacy routes redirect dashboard or 404; profile/password self-service API return 404/403; logout remains available in desktop and mobile UI.

- [ ] Write failing tests proving member navigation lacks profile, direct legacy route is handled, and member mutations are rejected.
- [ ] Run tests; verify RED.
- [ ] Remove profile links and member service actions, redirect legacy pages, reject legacy APIs before parsing sensitive input, preserve sign-out and admin reset.
- [ ] Run focused tests and existing admin member tests; verify PASS.
- [ ] Commit `refactor(member): remove self-service profile management`.

### Task 5: Regression, Browser Export, Security QA

**Files:**
- Modify/add: relevant unit, `tests/e2e/admin-members.spec.ts`, `tests/e2e/flexmeet.spec.ts`, `tests/e2e-http/real-http.spec.ts`
- Modify: `playwright.config.ts` only if isolated browser tests need documented configuration.

- [ ] Add browser assertions for responsive viewports 375×812, 390×844, 768×1024, 1024×768, 1366×768, 1536×864; assert no page overflow/dialog clipping where feasible.
- [ ] Add real browser download checks for extension, MIME, nonzero bytes, PDF header, SVG rendering, and no secret text.
- [ ] Add authorization/isolation test for a member against profile mutation and another member/avatar/card target.
- [ ] Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run test:e2e:http`, `npm run build`; record actual PASS/FAIL/SKIPPED.
- [ ] Fix task-scope failures, re-run affected and full gate.
- [ ] Commit `test(qa): complete task 6-11 regression coverage`.

### Task 6: Documentation and Final Git Verification

**Files:**
- Create: `docs/ADMIN_MEMBER_MANAGEMENT.md`, `docs/MEMBER_ID_CARD.md`, `docs/STREAK_ACHIEVEMENT.md`, `docs/CARD_EXPORT_ENGINE.md`
- Modify: `.docs/FRONTEND_API_CONTRACTS.md`, `.docs/DEVELOPMENT_PROGRESS.md`, `.docs/QA_REPORT.md`, `.docs/SECURITY.md` if policy changes need it

- [ ] Write docs in Indonesian using actual implementation and test output only.
- [ ] Update contracts: removed profile/password self-service endpoints, admin avatar/card behavior if needed, security policy.
- [ ] Update progress with task status, changed files, real tests, and generated commit SHAs after commits.
- [ ] Run `git diff --check`, inspect `git status`, staged diff, and secret scan before each commit.
- [ ] Detect whether `origin/main` push would trigger production deployment; do not push if unknown/unsafe, report status.
- [ ] Commit `docs(flexmeet): complete card streak and member management guides`.

## Self-review

- Task 6 requirements covered in Task 1.
- Task 7 requirements covered in Task 2.
- Task 8 requirements covered in Task 3.
- Task 9 requirements covered in Task 4.
- Task 10 requirements covered in Task 5.
- Task 11 requirements covered in Task 6.
- No deployment or production access planned.
