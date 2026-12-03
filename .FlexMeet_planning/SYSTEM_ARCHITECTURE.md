# FlexBox Attendance — System Architecture

**Recommended stack:** Next.js + TypeScript + Tailwind CSS + Better Auth + Drizzle ORM + PostgreSQL  
**Hosting:** VPS managed by Coolify  
**Architecture style:** Single web application with a trusted server layer, self-managed relational database, and private persistent file storage.

## 1. Architecture goals

- Keep the Member experience fast and mobile-first.
- Centralize attendance, permission and streak rules in trusted server-side services.
- Use PostgreSQL constraints and transactions to protect data integrity.
- Keep the browser away from direct database connections.
- Use self-hosted PostgreSQL managed as a Coolify database resource.
- Preserve data across application redeployments with persistent database and upload volumes.
- Make QR and token check-ins use exactly the same validation path.
- Keep the first release simple enough to operate on one VPS, while allowing later separation of database and object storage.

## 2. High-level infrastructure topology

```mermaid
flowchart TB
    M[Member Browser / Mobile Web]
    A[Admin Browser]
    DNS[DNS / Domain]
    PROXY[Coolify Proxy + HTTPS]
    APP[Next.js Application Container]
    AUTH[Better Auth]
    API[Trusted Server Services]
    ORM[Drizzle ORM]
    DB[(PostgreSQL Container<br/>Private Docker Network)]
    FILES[(Persistent Upload Volume<br/>Private Evidence Files)]
    SMTP[SMTP Provider]
    JOB[Coolify Scheduled Task]
    BK[(Off-server Backup Storage)]

    M --> DNS
    A --> DNS
    DNS --> PROXY
    PROXY --> APP
    APP --> AUTH
    APP --> API
    AUTH --> ORM
    API --> ORM
    ORM --> DB
    API --> FILES
    APP --> SMTP
    JOB --> APP
    DB --> BK
    FILES --> BK
```

The browser connects only to the web application over HTTPS. The Next.js server connects to PostgreSQL over the private Docker network created/used by Coolify. The database must not be exposed publicly for normal application traffic.

## 3. Technology choices

| Layer | Recommended technology | Responsibility |
|---|---|---|
| Web framework | Next.js App Router | Member/Admin routes, layouts, server rendering and API endpoints |
| Language | TypeScript | Shared types and safer application logic |
| Styling | Tailwind CSS | Responsive interface and design consistency |
| UI components | Accessible component library (for example, shadcn/ui) | Forms, dialogs, tables, navigation and feedback |
| Authentication | Better Auth | Email/password login, database-backed sessions, account activation/reset workflow and admin capabilities |
| ORM / database access | Drizzle ORM | Typed PostgreSQL queries, schema definitions and versioned migrations |
| Database | PostgreSQL | Auth-related records, profiles, meetings, participants, attendance, permissions, streak cache and audit logs |
| File storage | Private persistent volume mounted by Coolify | Permission photo evidence for MVP |
| Email | SMTP provider | Member activation and password-reset emails |
| Application hosting | VPS + Coolify | Docker deployment, domains, HTTPS proxy, environment variables, health checks and scheduled tasks |
| Database hosting | Coolify PostgreSQL resource | PostgreSQL container, private connection URL, persistent data volume and scheduled backups |
| Off-site backups | S3-compatible, SFTP or WebDAV destination | Copies of database backups; separately backed up upload volume |

Better Auth documents PostgreSQL support and a Drizzle adapter. Its Admin plugin supports protected user management and roles. Configure `emailAndPassword.disableSignUp = true`; create member identities only through the protected Admin provisioning service. Better Auth's default Admin plugin roles are `admin` and `user`; map `user` to the application's `member` role, or explicitly configure a custom `member` role and permissions. Pin dependency versions and generate the authentication schema for the exact version used by the project; do not assume generated table fields will remain unchanged between package upgrades.

## 4. Coolify deployment layout

For the MVP, deploy these resources in the same Coolify project and production environment:

1. **`flexbox-attendance-web`** — Next.js app from the Git repository, built using the repository Dockerfile.
2. **`flexbox-attendance-db`** — standalone PostgreSQL resource managed by Coolify.
3. **Persistent evidence volume** — mounted into the web container at the exact `UPLOAD_DIR` path.
4. **Coolify scheduled tasks** — invoke trusted application commands for session finalization and recurring meeting generation.

The web and database resources must share a private network/destination supported by Coolify. Use the generated internal PostgreSQL connection URL from Coolify. Keep database public access disabled and do not publish port `5432` unless a separate, explicit operational need exists. If remote database administration is required, prefer a private VPN/SSH tunnel or a tightly firewalled temporary route rather than a permanently public database port.

### PostgreSQL version and storage path

Select and pin a PostgreSQL major version for production. Coolify currently documents PostgreSQL 18 as its default selector choice, with a different default data path from earlier major versions: PostgreSQL 18 uses `/var/lib/postgresql`, while PostgreSQL 17 and earlier use `/var/lib/postgresql/data`. Preserve the exact data mount generated for the selected image. Do not edit or remove it during routine deployment, and take a verified backup before changing the image or storage mount.

## 5. Application modules

### Member module
- Dashboard and upcoming meetings.
- QR scanner and camera permission handling.
- Backup-token input.
- Attendance history and filters.
- Streak summary and history.
- Permission submission and request tracking.
- Profile and account settings.

### Admin module
- Dashboard and operational metrics.
- Member account provisioning and status management.
- One-time and recurring meeting management.
- Participant roster management.
- Attendance session control and QR display.
- Backup-token generation/revocation.
- Permission review queue.
- Attendance correction and audit history.
- Basic reports.

### Domain services
Keep business logic in explicit server-only domain services rather than hiding it inside page components:

- `account-provisioning`
- `meeting-scheduling`
- `participant-roster`
- `attendance-session`
- `attendance-code`
- `check-in`
- `permission-review`
- `attendance-finalization`
- `streak-calculation`
- `evidence-storage`
- `audit-log`

## 6. Trusted operations

The following operations must not be unrestricted client-side database writes:

| Operation | Trusted validation |
|---|---|
| Create member | Caller is admin; unique email; safe role assignment; create Better Auth identity and member profile consistently; send activation link |
| Open attendance session | Caller is admin; meeting is eligible; use configured open/close window |
| Generate QR | Caller is admin; session is eligible; create high-entropy secret and store hash |
| Generate backup token | Caller is admin; session is open; generate numeric token, hash it and apply expiry/attempt policy |
| Check in | Authenticated member, active account, participant roster, session window, credential validity, duplicate prevention, permission state and late threshold |
| Approve/reject permission | Caller is admin; request is pending; member has not already checked in; record reviewer and timestamp |
| Serve evidence photo | Authenticated requester is the owner or an authorized admin; stream private file without exposing a public path |
| Close session | Caller is admin or trusted scheduled task; finalize missing participants; revoke codes; recalculate streaks |
| Correct attendance | Caller is admin; require reason; update record and recalculate streak; write audit log |
| Suspend/reactivate account | Caller is admin; update account status; revoke sessions on suspension; write audit log |

Every service must obtain identity from a verified server-side Better Auth session. Never trust `userId`, `role`, `memberId`, `isAdmin` or attendance status sent by the browser without server-side verification.

## 7. QR and token design

### Static session QR

The QR remains constant while the attendance session is active. It contains an opaque, high-entropy credential or URL containing that credential. It must not contain a raw sequential meeting ID, member ID, database credential or service secret.

- Generate the raw credential server-side using a cryptographically secure random generator.
- Store only its cryptographic hash in PostgreSQL.
- Return the raw value only to the authorized Admin display; never log it.
- Validate session status, expiry and revocation on every scan.
- Admin can revoke/regenerate the QR if it is exposed.
- A shared screenshot cannot be detected reliably by a static QR alone. MVP mitigations are authenticated accounts, roster validation, one check-in per meeting, configurable validity, rate limits and live admin monitoring.

### Backup token

Generate an 8-digit numeric, meeting-specific token (recommended). Store only a hash and return the plaintext token to the admin once. Apply expiry, per-user/per-session/IP attempt limits and a clear error response. Each eligible member may use the session token once for that meeting; a token is not globally consumed by the first member who enters it.

### One check-in service

QR and token input must call the same check-in service. Only credential lookup/type differs; all session, identity, roster, time-window and duplicate checks are identical.

## 8. Check-in sequence

```mermaid
sequenceDiagram
    participant Member
    participant Web as Next.js Web
    participant API as Trusted Check-in Service
    participant DB as PostgreSQL

    Member->>Web: Scan QR or enter backup token
    Web->>API: Submit credential with authenticated session
    API->>DB: Validate user, session, code, roster and time window
    DB-->>API: Validation result
    API->>DB: Insert attendance + recalculate streak in transaction
    DB-->>API: Attendance outcome and current streak
    API-->>Web: Safe success/error result
    Web-->>Member: Show check-in status
```

The database must enforce uniqueness even if two requests race or a member retries after a network timeout. Use a unique constraint and transaction/locking strategy. Return a stable already-checked-in response where appropriate; never increment streak twice.

## 9. Permission workflow architecture

1. Member submits a reason and optional photo.
2. Server validates session, meeting eligibility, request uniqueness, file type/size and ownership.
3. Evidence is saved to the configured persistent upload directory using a random filename.
4. A permission request is created with `pending` status and a relative `evidence_path`.
5. Admin opens the request. A server route authorizes the admin and streams the photo; no public/static evidence URL is exposed.
6. Admin approves or rejects; trusted backend validates that the request remains pending and that the member has not already checked in.
7. Backend updates request status, attendance outcome when appropriate, reviewer metadata, audit log and streak cache.

If a member completes a valid check-in while a permission request is pending, the check-in becomes the actual attendance event and the pending request is withdrawn/resolved with an auditable system reason. An approved permission prevents subsequent member check-in unless an admin explicitly reverses that decision through an audited correction.

## 10. Recurring-meeting architecture

A recurring series is a template; each occurrence is a separate `meetings` row. The scheduling service:

- validates recurrence settings and timezone;
- previews occurrences before saving;
- generates a bounded future horizon (suggested initial horizon: 8 weeks);
- snapshots active members into each occurrence's participant roster;
- gives every occurrence its own session and credentials;
- updates future scheduled occurrences when a series changes, without rewriting active or completed records.

For MVP, prefer a clear supported recurrence set (weekly and monthly) over a fully general calendar-rule editor.

## 11. Session lifecycle and scheduled jobs

Attendance sessions can be opened and closed manually by an admin. Coolify Scheduled Tasks should run a trusted command inside the deployed application container to:

- close sessions whose configured end time has passed;
- revoke expired credentials;
- finalize eligible participant attendance outcomes;
- recalculate affected streaks;
- generate future occurrences for active recurring series when needed.

Use an idempotent command and database-level lock (for example, a PostgreSQL advisory lock or row-locking strategy) so duplicate invocations cannot finalize the same session twice. Do not expose a public unauthenticated cron endpoint just to trigger internal jobs. Configure the Coolify task timezone intentionally; application event calculations must still use stored `timestamptz` and the meeting's timezone.

## 12. Security controls

### Application and authentication
- Use Better Auth with secure, HttpOnly, SameSite cookies and HTTPS.
- Keep the initial admin bootstrap operation outside public registration; document and rotate bootstrap credentials.
- Set Better Auth `emailAndPassword.disableSignUp = true` and enforce admin-only provisioning server-side; do not rely on hiding the registration page as the only protection.
- Verify role and ownership server-side on every privileged request.
- Add CSRF/origin protections appropriate to cookie-authenticated mutations.
- Rate-limit login, activation, password-reset, QR and token validation endpoints.
- Store password hashes and session secrets only through the authentication library's supported mechanisms.

### PostgreSQL
- Keep PostgreSQL private to the Coolify network; do not expose `5432` publicly by default.
- Use different PostgreSQL credentials for migrations/ownership and application runtime.
- Application runtime role must not be a superuser or table owner.
- Grant only the required schema/table/sequence privileges.
- Use transactions and constraints for attendance integrity.
- Enforce record authorization in server-side services. PostgreSQL RLS can be a defense-in-depth layer only after per-request identity propagation and policy tests are designed correctly.
- Keep `DATABASE_URL`, migration credentials and Better Auth secret out of the client bundle and source control.

### QR, token and evidence
- Store QR/token hashes, never plaintext secrets.
- Never include token strings, passwords, cookies, signed links or evidence in logs.
- Validate uploaded image signature, MIME, size and dimensions.
- Do not put evidence in the Next.js `public/` directory.
- Restrict evidence retrieval to its owner and admins through an authenticated server route.

### VPS and Coolify
- Expose only required public ports: HTTP/HTTPS and restricted SSH; keep Coolify control access appropriately protected.
- Use domain HTTPS managed through the Coolify proxy.
- Keep secrets in Coolify environment variables, not in Dockerfile build args or committed `.env` files.
- Apply server/provider firewall rules and security updates.
- Back up PostgreSQL and the evidence volume separately, with at least one off-server copy.
- Test a restore to a disposable target; a green backup job alone is not proof of recoverability.

## 13. Suggested project structure

```text
flexbox-attendance/
├── app/
│   ├── (auth)/
│   │   ├── login/
│   │   ├── activate/
│   │   └── reset-password/
│   ├── (member)/
│   │   ├── dashboard/
│   │   ├── scan/
│   │   ├── token/
│   │   ├── attendance/
│   │   ├── streak/
│   │   ├── permissions/
│   │   └── profile/
│   ├── (admin)/
│   │   └── admin/
│   │       ├── dashboard/
│   │       ├── members/
│   │       ├── meetings/
│   │       ├── attendance/
│   │       ├── permissions/
│   │       ├── reports/
│   │       └── settings/
│   └── api/
│       ├── auth/[...all]/
│       ├── admin/
│       ├── attendance/
│       ├── permissions/
│       └── files/
├── components/
│   ├── ui/
│   ├── member/
│   └── admin/
├── features/
│   ├── accounts/
│   ├── meetings/
│   ├── attendance/
│   ├── permissions/
│   └── streaks/
├── lib/
│   ├── auth/
│   ├── db/
│   │   ├── schema/
│   │   └── migrations/
│   ├── mail/
│   ├── storage/
│   ├── validation/
│   └── security/
├── server/
│   ├── services/
│   ├── repositories/
│   └── jobs/
├── scripts/
│   ├── bootstrap-admin.ts
│   ├── finalize-sessions.ts
│   └── generate-meetings.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── Dockerfile
├── drizzle.config.ts
└── package.json
```

The actual folder convention can be adjusted. The important boundary is that privileged database operations and filesystem access remain server-only modules.

## 14. Environment configuration

Use separate local and production values. Do not commit `.env` files or secrets.

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development` or `production` |
| `APP_URL` | Canonical public HTTPS application URL |
| `BETTER_AUTH_URL` | Canonical URL used by Better Auth |
| `BETTER_AUTH_SECRET` | High-entropy server-only auth secret |
| `DATABASE_URL` | Internal PostgreSQL connection string for app runtime role |
| `MIGRATION_DATABASE_URL` | Separate migration/owner connection; use only during release migration step |
| `UPLOAD_DIR` | Absolute mounted path for private evidence files |
| `SMTP_HOST` / `SMTP_PORT` | SMTP server settings |
| `SMTP_USER` / `SMTP_PASSWORD` | SMTP credentials |
| `MAIL_FROM` | Verified sender address |

Optional values such as `TRUSTED_ORIGINS`, `LOG_LEVEL` and `BACKUP_*` may be added if the selected libraries require them. Keep all secrets on the server/Coolify side. The variable names must match the implementation and the pinned library configuration before production deployment.

## 15. Environments and release process

### Local development
- Run Next.js locally.
- Run PostgreSQL using Docker Compose or a dedicated development PostgreSQL instance.
- Use local non-production SMTP credentials or a mail-capture tool.
- Store test uploads in a local ignored folder.
- Run migrations from the committed Drizzle migration files.

### Staging (recommended if VPS capacity allows)
- Deploy a separate application resource and separate staging database/schema.
- Use non-production account data and non-production email credentials.
- Test migrations, account activation, QR/token flows, uploads and backups before production.

### Production
- Deploy the Next.js app from Git via Coolify using the repository Dockerfile.
- Connect to the PostgreSQL internal URL generated by Coolify.
- Mount persistent storage to `UPLOAD_DIR`.
- Configure HTTPS domain, environment secrets and health check.
- Apply reviewed migrations before/with the compatible application release.
- Confirm database connectivity, upload/read evidence, email activation and scheduled tasks.

For database migrations, take a backup before risky schema changes. Prefer backward-compatible expand/contract migrations. Never run `drizzle-kit push` as the production deployment strategy.

## 16. Testing strategy

### Unit tests
- Late-threshold calculation.
- Streak calculation across present/late/absent/excused/pending/cancelled/optional meetings.
- Recurrence occurrence generation and timezone handling.
- QR/token expiry and revocation.
- Permission and participant eligibility rules.

### Integration tests
- Admin member provisioning and activation.
- QR and token check-in transaction.
- Duplicate and concurrent check-in prevention.
- Permission approval/rejection and attendance outcome changes.
- Session closure and absence finalization.
- Streak recalculation after historical correction.
- Private evidence upload and authorization checks.
- PostgreSQL runtime role cannot perform schema-owner/superuser operations.

### End-to-end tests
- Admin creates member; member activates account.
- Admin creates one-time meeting; member checks in using QR.
- Member checks in using backup token.
- Admin creates recurring series and verifies distinct occurrences.
- Member submits permission; admin approves/rejects.
- Member views history and streak.
- Unauthorized member attempts to access another member's records/evidence and is denied.
- Application redeploy does not lose PostgreSQL data or evidence uploads.

## 17. MVP implementation order

1. Next.js foundation, Better Auth, PostgreSQL connectivity, Drizzle migrations and server authorization.
2. Admin bootstrap, member provisioning and activation.
3. Meeting and recurring-series management with participant snapshots.
4. Session lifecycle and attendance control UI.
5. Static QR and backup-token generation/validation.
6. Attendance records, late status, finalization and streak calculation.
7. Permission submission, private persistent evidence storage and approval workflow.
8. Reports, audit log, manual correction and security testing.
9. Coolify production deployment, backup/restore rehearsal, monitoring and operational handover.

## 18. Official technical references

- [Better Auth — Installation, database adapters and PostgreSQL](https://better-auth.com/docs/installation)
- [Better Auth — Admin plugin](https://better-auth.com/docs/plugins/admin)
- [Better Auth — Email/password configuration](https://better-auth.com/docs/authentication/email-password)
- [Coolify — PostgreSQL](https://coolify.io/docs/databases/postgresql)
- [Coolify — Backups](https://coolify.io/docs/databases/backups)
- [Coolify — Application persistent storage](https://coolify.io/docs/applications/configuration/persistent-storage)
- [Coolify — Dockerfile deployments](https://coolify.io/docs/applications/builds/dockerfile)
- [Coolify — Scheduled Tasks](https://coolify.io/docs/applications/operations/scheduled-tasks)
