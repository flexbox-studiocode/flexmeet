# FlexBox Attendance — Product Requirements Document

**Version:** 1.1 (Draft)  
**Status:** Product decisions confirmed; infrastructure revised for PostgreSQL + VPS + Coolify  
**Product type:** Responsive web application  
**Default timezone:** Asia/Jakarta (WIB)

## 1. Product overview

FlexBox Attendance is an internal attendance management system for FlexBox team meetings. It provides one trusted source of truth for member accounts, meeting schedules, QR/token check-ins, permission requests, attendance history and attendance-only streaks.

The application has two role-based experiences:

- **Member:** checks in using a meeting QR code or backup token, views attendance history and streak, submits a permission request with a clear reason and optional photo evidence, and manages their own profile.
- **Admin:** creates member accounts, manages one-time and recurring meetings, opens/closes attendance sessions, displays QR codes and backup tokens, reviews permission requests, manages attendance records and views reports.

The product is not intended to be a general HR, payroll or public event-registration system.

## 2. Confirmed product decisions

| Area | Decision |
|---|---|
| Platform | Responsive web application |
| Meeting schedule | Both one-time and recurring meetings |
| Account creation | Admin creates member accounts manually; no public self-registration |
| Account activation | Member activates the admin-created account and sets a personal password |
| QR behavior | Static QR remains unchanged while the attendance session is active |
| QR validity | Admin-configurable session opening/closing time and credential expiry |
| Backup method | Meeting-specific backup token for QR failure |
| Permission | Every request requires admin approval |
| Evidence | Clear reason required; additional description and photo evidence supported |
| Streak | Counts actual attendance only; approved permission breaks the streak |
| Late arrival | Counts as actual attendance and increments streak |
| Cancelled meeting | Excluded from attendance completion and streak calculation |
| Database | PostgreSQL hosted on the team's VPS |
| Deployment | Docker-based deployment managed through Coolify |

### Additional recommended operating defaults

These are implementation defaults from the planning design and can be adjusted before development:

- A newly created meeting counts toward streak by default. Admin can mark an optional meeting as `counts_for_streak = false`; such a meeting neither increments nor breaks a streak.
- An occurrence's participant roster is snapshotted when the meeting is created. Admin may include/exclude members before the meeting starts.
- The default attendance QR validity is the configured attendance-session window. Admin may shorten the QR credential expiry or regenerate/revoke it.
- A backup token is recommended to be 8 numeric digits, meeting-specific, and valid only during the active session. Different eligible members may each use the token once for that meeting.

## 3. Goals and success criteria

### Goals
1. Make check-in during a FlexBox meeting fast and reliable.
2. Provide a secure fallback when a member cannot scan the QR code.
3. Give members clear visibility into their own attendance and attendance-only streak.
4. Give admins a reliable workflow for meeting operations and permission approval.
5. Preserve an auditable history for manual attendance changes and administrative decisions.
6. Operate using a self-managed PostgreSQL database and an application hosted on the FlexBox VPS through Coolify.

### Suggested MVP success measures
- A member can complete a valid QR or token check-in without admin data entry.
- Duplicate check-ins for the same member and meeting are rejected.
- Admin can create a one-time meeting and a recurring meeting series.
- Attendance records can be reconciled against each meeting's participant list.
- Permission requests and decisions are visible to the relevant member and admins.
- Streak updates immediately after a successful check-in and is recalculated after an authorized correction.
- App and database survive normal redeployments without losing attendance data or uploaded evidence.
- A PostgreSQL backup and a file-volume backup can be restored and verified.

## 4. Users and roles

### Member
- Can view their own profile, assigned meetings, attendance history, streak and permission requests.
- Can check in only for meetings in which they are a participant.
- Can submit a permission request for a meeting.
- Cannot change their role, attendance record, approval status or another member's data.
- Cannot create an account through public self-registration.

### Admin
- Can create, activate, suspend and manage member accounts.
- Can create and manage one-time meetings and recurring meeting series.
- Can manage the participant list for a meeting.
- Can open/close an attendance session, generate/revoke QR and backup-token credentials, and monitor check-ins.
- Can approve/reject permission requests.
- Can correct attendance with a mandatory reason; every such action is audited.
- Can view reports and member-level attendance summaries.

### Account provisioning rule

There is no public sign-up page. An admin enters the member's name, email and optional member code from Member Management. A trusted server-side operation creates the authentication identity and member profile. The system sends a one-time activation/password-setup link so the member can activate the account and set a personal password. The initial credential must be random and unknown to the member. Activation links must expire, be single-use and never be logged in plaintext. The Admin role is assigned only through a protected admin/bootstrap operation.

Recommended implementation: Better Auth with its PostgreSQL-compatible Drizzle adapter and Admin plugin. Configure `emailAndPassword.disableSignUp = true` so public email/password registration is disabled; member provisioning is performed only through a protected Admin server operation. The Admin plugin's built-in `admin`/`user` role model must be mapped consistently to the product's `admin`/`member` roles (or configured with a custom `member` role). Better Auth secrets and database credentials remain server-only.

## 5. Information architecture

### Member application
1. **Beranda** — attendance summary, current streak, next meeting, active session and quick actions.
2. **Scan QR** — camera-based QR check-in.
3. **Input Token** — manual entry of the backup token.
4. **Rekap Absensi** — chronological meeting history, status, check-in time and method.
5. **Streak** — current streak, longest streak and streak history.
6. **Izin & Riwayat** — submit permission and track pending/approved/rejected requests.
7. **Profile** — personal and account details, password/security actions.

### Admin application
1. **Dashboard** — members, upcoming meetings, attendance summary and pending permissions.
2. **Meeting Management** — one-time meetings, recurring series, generated occurrences and participant lists.
3. **Attendance Control** — open/close session, display QR, create backup token and monitor check-ins.
4. **Member Management** — create accounts, edit member details, activate/suspend accounts.
5. **Attendance Records** — meeting roster, present/late/permission/absent statuses and audited corrections.
6. **Permission Approval** — inspect request reason/evidence and approve/reject with an optional admin note.
7. **Reports & Analytics** — meeting and member attendance summaries.
8. **Settings** — default timezone, check-in defaults and system-level settings.

## 6. Main workflows

### 6.1 Admin creates a member account
1. Admin opens Member Management and selects Create Member.
2. Admin enters full name, email and optional member code.
3. Backend verifies the caller has the Admin role and validates the unique email.
4. A server-side provisioning service creates the Better Auth identity and linked `member_profiles` row consistently.
5. System creates/sends a one-time activation/password-setup link through the configured SMTP provider.
6. Member activates the account, verifies the email as required and sets a password.
7. Admin can suspend or reactivate the account later. Suspension must prevent new login and revoke existing sessions.

### 6.2 Admin creates a one-time meeting
1. Admin enters title, description, start/end time and check-in window.
2. Admin sets whether the meeting counts toward streaks (default: yes).
3. System snapshots active members into the meeting participant list.
4. Admin can include/exclude participants before the meeting.
5. Meeting appears in the upcoming schedule.

### 6.3 Admin creates a recurring meeting
1. Admin enters meeting details and recurrence settings (frequency, interval, weekday/month day, start date and optional end date).
2. System previews the occurrences before saving.
3. System creates individual meeting occurrences for the configured horizon.
4. Each occurrence has its own participant list, attendance session, QR credential and backup token.
5. Editing the series affects future scheduled occurrences only; completed or active occurrences are not silently rewritten.

### 6.4 Member checks in using QR
1. Member signs in and opens Scan QR.
2. Member scans the static QR shown by the admin.
3. Backend verifies the authenticated member, meeting/session, QR credential, time window, participant eligibility and duplicate status.
4. Backend creates one attendance record with `present` or `late` status and `qr` method.
5. Streak is recalculated immediately and the member receives a confirmation.

### 6.5 Member checks in using backup token
1. Member opens Input Token and enters the meeting-specific code.
2. Backend applies the same eligibility and time checks as QR check-in.
3. Backend validates the token, applies rate limits, creates the attendance record with `token` method and recalculates streak.

### 6.6 Member submits permission
1. Member selects a meeting and enters a clear reason.
2. Member may add supporting details and upload an optional photo.
3. System stores the request as Pending. Evidence is stored on a private persistent volume on the VPS for the MVP; the file is not publicly addressable.
4. Admin reviews the reason and evidence, then approves or rejects the request.
5. The decision, reviewer and timestamp are recorded. Member can see the decision and admin note.

### 6.7 Admin closes a session
1. Admin closes the attendance session, or a Coolify scheduled task invokes the trusted close-session command after the configured end time.
2. Members with valid check-ins keep their `present` or `late` status.
3. Approved permissions become `excused`.
4. Pending permission requests become `pending_review` after the attendance outcome is due.
5. Other eligible participants without a check-in or permission become `absent`.
6. Streaks are recalculated for affected members. `pending_review`, `excused` and `absent` are not actual attendance and break the streak.

## 7. Business rules

| ID | Rule |
|---|---|
| BR-01 | Only admins can create member accounts. Public self-registration is disabled. |
| BR-02 | A member must be authenticated to check in. |
| BR-03 | A member may check in only if listed as a participant for that meeting. |
| BR-04 | Each meeting has at most one attendance session in the MVP. |
| BR-05 | QR and backup token are unique to a meeting session and cannot be used after revocation or expiry. |
| BR-06 | Check-in is accepted only while the session is open and within its configured time window. |
| BR-07 | Each member can have only one attendance record per meeting. Repeated scans do not add another record or streak count. |
| BR-08 | The backend determines `present` versus `late` using the meeting's configured late threshold and server time. |
| BR-09 | Both QR and backup-token check-ins count as actual attendance. |
| BR-10 | Late attendance is still actual attendance and increments the streak. |
| BR-11 | A permission request requires a reason and admin approval. Photo evidence is optional. |
| BR-12 | Approved permission is recorded as `excused` and breaks the attendance streak; it does not earn a streak point. |
| BR-13 | Rejected permission does not count as attendance. If no valid check-in exists by session close, the member becomes `absent`. |
| BR-14 | A pending permission request is not attendance. Once the meeting outcome is due, it breaks the current attendance-only streak while awaiting decision. |
| BR-15 | Cancelled meetings are excluded from attendance completion and streak calculations. |
| BR-16 | Each meeting has a `counts_for_streak` flag, defaulting to true. Optional meetings can be excluded by an admin; an excluded meeting neither adds nor breaks a streak. |
| BR-17 | Only countable meetings with finalized attendance outcomes are used to determine a member's streak. A valid check-in in the current open session contributes immediately. |
| BR-18 | Any manual attendance correction requires a reason and creates an audit-log entry. |
| BR-19 | Admin approval/rejection decisions record the acting admin and decision time. |
| BR-20 | All authoritative time validation uses server time; display defaults to Asia/Jakarta. |
| BR-21 | PostgreSQL is reachable by the application only through Coolify's private network. Public database access is disabled by default. |
| BR-22 | Uploaded evidence is stored on persistent storage outside the application container's ephemeral filesystem and is served only after authorization. |
| BR-23 | Production schema changes are applied through reviewed, version-controlled migrations. |

## 8. Streak definition

A streak is the number of consecutive **countable meeting occurrences** that a member actually attended.

- `present` and `late`: increment by one.
- `excused`, `absent` and unresolved `pending_review` after the meeting outcome is due: break/reset the current streak.
- Cancelled meetings and meetings with `counts_for_streak = false`: excluded from the sequence.
- QR and token are equivalent for streak purposes.
- Duplicate check-in attempts never increment streak twice.
- Successful check-in updates the current streak immediately.
- Admin corrections to historical attendance trigger a recalculation of current and longest streak.

**Example:** Present → Present → Approved Permission → Present results in a current streak of 1. The permission is legitimate, but it is not actual attendance and therefore does not preserve the streak.

## 9. Attendance statuses

| Status | Meaning | Counts as actual attendance? | Streak behavior |
|---|---|---:|---|
| Present | Checked in before late threshold | Yes | +1 |
| Late | Checked in after late threshold but within session | Yes | +1 |
| Pending Review | Permission request awaiting decision after outcome is due | No | Breaks |
| Excused | Permission approved | No | Breaks |
| Absent | No valid check-in and no approved permission | No | Breaks |

A permission request has its own workflow status: `pending`, `approved`, `rejected` or `withdrawn`. Do not conflate permission workflow status with final attendance status.

## 10. QR and backup-token security

### Static QR
- QR remains constant during the active attendance session, as requested.
- QR contains an opaque high-entropy credential or a URL carrying that credential; it must not expose a raw sequential meeting ID or privileged data.
- Store only a cryptographic hash of the credential in PostgreSQL.
- Credential is valid only during its configured window and while the session is open.
- Admin can revoke/regenerate it if exposed.
- A screenshot can be shared. Static QR alone cannot prove physical presence. MVP mitigations are authenticated accounts, roster validation, one check-in per meeting, configurable validity, rate limits and live admin monitoring.

### Backup token
- Generate a meeting-specific numeric token (recommended: 8 digits) for members who cannot scan.
- Store only a hash, not the raw token.
- Show the raw token to the admin only when generated; do not log it.
- Token expires with the session or earlier according to admin settings.
- A member can use it only once for that meeting; other eligible members may also use the same session token once each.
- Apply attempt limits and rate limiting to reduce guessing.
- QR and token both call the same server-side check-in logic.

## 11. MVP scope

### Included
- Authentication and role-based access (Admin and Member).
- Admin-created member accounts and one-time activation flow.
- Member and Admin dashboards.
- One-time meetings and recurring meeting series.
- Participant roster per meeting.
- Static QR attendance with configurable session window/expiry.
- Meeting-specific backup token.
- Present/late classification.
- Attendance history and summary.
- Permission request with reason, optional description and photo evidence.
- Admin approval/rejection.
- Current and longest streak.
- Manual attendance correction with audit log.
- Basic meeting/member reports.
- PostgreSQL persistence, private evidence-volume persistence, scheduled session finalization and production backups.

### Deferred
- GPS/geofencing and device binding.
- Face recognition or biometric verification.
- Offline check-in.
- WhatsApp/Telegram notifications.
- Public leaderboard and gamification rewards.
- Advanced export/report builder.
- Multiple independent organizations/tenants.
- Multi-node application scaling and distributed object storage.

## 12. Non-functional requirements

- **Security:** enforce authorization in trusted backend services; use least-privilege PostgreSQL roles; keep database, auth, SMTP and backup secrets server-only. PostgreSQL RLS may be added as defense-in-depth only with a correct per-request identity design.
- **Privacy:** permission evidence is private and accessible only to the request owner and authorized admins.
- **Integrity:** attendance insert and streak update must be atomic or recoverable through deterministic recalculation.
- **Reliability:** duplicate submissions, network retries and repeated scans must not create duplicate attendance.
- **Responsive UX:** member flows must work on common mobile browsers; admin flows must work on desktop and tablet.
- **Accessibility:** clear status labels, keyboard-accessible forms, adequate contrast and camera permission guidance.
- **Time handling:** persist timestamps as timezone-aware values; display in Asia/Jakarta by default.
- **Auditability:** record sensitive admin actions, permission decisions, code revocations and attendance corrections.
- **Deployment safety:** normal application redeployments must not delete PostgreSQL data or uploaded evidence.
- **Backup and recovery:** PostgreSQL and evidence files must have separate backups, at least one copy outside the VPS, and periodic restore tests.
- **Observability:** application and database health must be monitored; logs must not contain credentials, QR/token plaintext or private evidence.

## 13. Acceptance criteria

### Account management
- An unauthenticated visitor cannot create an account.
- An admin can create a member account with a unique email.
- A member can activate the account and set a password using a one-time link.
- A member cannot elevate their role or view another member's private data.
- A suspended account cannot create new sessions and existing sessions are revoked.

### Meeting management
- Admin can create a one-time meeting.
- Admin can define a recurring series and preview generated occurrences.
- Every occurrence has a separate participant list and attendance session.
- Admin can exclude optional meetings from streak calculations.

### Check-in
- A valid QR check-in records exactly one attendance row.
- A valid token check-in records exactly one attendance row.
- An invalid, expired, revoked, closed-session or non-participant attempt is rejected.
- A second check-in for the same meeting is rejected without increasing streak.
- Backend server time determines on-time versus late status.
- The member sees a safe success/failure message that explains the outcome.

### Permission
- Member must enter a reason before submitting.
- Member can attach an optional photo.
- Evidence cannot be fetched through a public/static URL.
- Admin can inspect evidence and approve/reject with an optional note.
- The final decision is visible to the member and stored with reviewer metadata.
- Approved permission does not increment or preserve streak.

### Streak
- Valid QR or token attendance updates streak immediately.
- Present and late both increment streak.
- Approved permission and absence break streak.
- Cancelled and excluded meetings do not affect streak.
- A correction to a past attendance record triggers correct recalculation.

### Deployment and data durability
- Application connects to PostgreSQL using an internal Coolify connection URL.
- PostgreSQL port `5432` is not publicly exposed for normal application use.
- PostgreSQL data survives an application/database container recreation using persistent storage.
- Permission evidence survives app redeployment because its directory is mounted as persistent storage.
- A backup restore test verifies both PostgreSQL data and evidence files.

## 14. Key product and operational risks

| Risk | Mitigation |
|---|---|
| Static QR is shared with an absent member | Authenticated check-in, roster validation, one record per member, limited validity, admin monitoring; consider physical-presence controls later |
| Token guessed or shared | 8-digit token, hashing, short expiry, rate limits, one use per member/meeting |
| Duplicate requests due to poor connectivity | Unique constraint and idempotent check-in operation |
| Incorrect streak after manual correction | Recompute from authoritative attendance records after changes |
| Evidence photo exposed publicly | Private persistent directory; authenticated file-serving route; random paths |
| Recurring series edits rewrite historical meetings | Only update future scheduled occurrences; retain completed history |
| App redeploy loses uploaded files | Coolify persistent volume mounted to the configured upload directory |
| VPS or disk failure | Off-server PostgreSQL and upload-volume backups; documented restore procedure |
| Database exposed to the public internet | Private Docker network; do not publish port 5432; restrict firewall and SSH |
| Unreviewed schema change breaks production | Version-controlled migrations, backup before risky changes, staged deployment and rollback plan |

## 15. Proposed implementation sequence

1. Project foundation: Next.js, Better Auth, PostgreSQL connectivity, Drizzle schema/migrations and server authorization.
2. Admin member provisioning and member activation.
3. Meeting and recurring-series management with participant snapshots.
4. Session lifecycle, static QR and backup-token generation/validation.
5. Attendance records, late status, finalization and streak calculation.
6. Permission submission, private evidence storage and approval workflow.
7. Reports, audit log, manual correction and production hardening.
8. Coolify deployment, backups, restore drill, monitoring and acceptance testing.
