# FlexBox Attendance — VPS + Coolify Deployment Guide

**Target:** One VPS managed by Coolify  
**Application:** Next.js container  
**Database:** PostgreSQL container/resource  
**Evidence files:** Private persistent volume on the VPS for MVP  
**Status:** Deployment plan; fill in actual VPS, domain and provider values during implementation

## 1. Target topology

```mermaid
flowchart TB
    U[Members and Admins]
    DNS[Domain DNS]
    P[Coolify HTTPS Proxy]
    APP[Next.js App Container]
    DB[(PostgreSQL Container<br/>Private Network)]
    VOL[(Evidence Persistent Volume)]
    SMTP[SMTP Provider]
    COOL[Coolify Scheduler]
    BACKUP[Off-site Backup Destination]

    U --> DNS --> P --> APP
    APP --> DB
    APP --> VOL
    APP --> SMTP
    COOL --> APP
    DB --> BACKUP
    VOL --> BACKUP
```

For the MVP, the app and PostgreSQL can run on the same VPS but must remain separate containers/resources. Their communication should use Coolify's internal network URL. Port `5432` should not be publicly exposed.

## 2. Prerequisites

Before deployment, prepare:

- A supported Linux VPS with sufficient CPU, RAM and SSD space for Coolify, the Next.js application, PostgreSQL and uploaded photos. Exact sizing depends on member count, meeting frequency, file retention and concurrent use; benchmark before production rather than assuming a fixed minimum.
- A domain or subdomain for the application (for example, `attendance.your-domain.tld`).
- SSH access with a non-root operational user where practical; restrict SSH access by firewall/IP allowlist.
- Git repository containing the application and Dockerfile.
- SMTP service/credentials for member activation and password-reset email.
- Off-site backup destination (S3-compatible, SFTP or WebDAV).
- A documented owner for VPS updates, backup checks and incident response.

## 3. Network and security baseline

- Allow public inbound HTTP/HTTPS for the application proxy.
- Allow SSH only from trusted addresses where possible.
- Keep PostgreSQL port `5432` private to the Coolify Docker network.
- Restrict access to the Coolify control panel; do not expose it broadly without authentication and network controls.
- Use HTTPS for the public application domain.
- Store all production secrets in Coolify environment settings, not in Git, Dockerfile layers, build arguments or client-side variables.
- Apply regular OS, Docker, Coolify and application dependency updates.

## 4. Create the Coolify project and resources

1. Create a Coolify project named `FlexBox Attendance`.
2. Create a production environment.
3. Add a standalone PostgreSQL database resource to the same server and compatible network destination as the application.
4. Select and pin a PostgreSQL major version. Do not use a floating `latest` tag for production.
5. Review the generated database name, username, password, internal URL, data volume and health check.
6. Keep public database access disabled. Copy the generated internal PostgreSQL URL for the app's `DATABASE_URL`.
7. Create the application resource from the Git repository and select the repository Dockerfile build strategy.
8. Configure the application domain and exposed internal port (normally `3000`, matching the app's runtime).
9. Add a persistent volume mount for evidence uploads. The destination path must match the `UPLOAD_DIR` value inside the container (example: `/app/data/uploads`).
10. Configure the health check and deploy.

Coolify's generated PostgreSQL data path differs by major version. Current documentation lists `/var/lib/postgresql` for PostgreSQL 18 and `/var/lib/postgresql/data` for PostgreSQL 17 and earlier. Preserve the data mount created for the selected image; do not casually edit or remove it.

## 5. Environment variables

The exact names depend on the implementation, but the expected production configuration is:

| Variable | Example / purpose | Secret? |
|---|---|---:|
| `NODE_ENV` | `production` | No |
| `APP_URL` | `https://attendance.your-domain.tld` | No |
| `BETTER_AUTH_URL` | Same canonical HTTPS app URL | No |
| `BETTER_AUTH_SECRET` | High-entropy secret, at least the library's current minimum | Yes |
| `DATABASE_URL` | Coolify internal PostgreSQL URL using app runtime role | Yes |
| `MIGRATION_DATABASE_URL` | Separate migration/owner URL, available only to the migration step | Yes |
| `UPLOAD_DIR` | `/app/data/uploads` | No |
| `SMTP_HOST` | SMTP host | No |
| `SMTP_PORT` | SMTP port | No |
| `SMTP_USER` | SMTP account | Yes |
| `SMTP_PASSWORD` | SMTP password | Yes |
| `MAIL_FROM` | Verified sender identity | No |

Add optional trusted-origin, log-level and mail-provider variables only as required by the pinned packages. Do not prefix secrets with `NEXT_PUBLIC_` or any other client-exposed prefix.

## 6. PostgreSQL role design

Use at least two database credentials:

1. **Migration/owner role:** owns application schemas and applies migrations. It is not used by the normal running web app.
2. **Application runtime role:** used by Next.js for normal queries and transactions. It is not a superuser and should have only the required schema/table/sequence permissions.

The database superuser created by Coolify should not be used as the everyday app connection. Set a strong unique password and keep credentials in Coolify. Use TLS/SSL where database connections cross an untrusted network; for same-host private Docker networking, follow the selected PostgreSQL and Coolify networking setup.

## 7. Docker build and application runtime

The repository should include a production Dockerfile with:

- pinned Node.js base image compatible with the project's Node.js version;
- dependency installation using the committed lockfile;
- separate build and runtime stages where practical;
- production-only runtime dependencies;
- a non-root runtime user;
- no secret copied into an image layer;
- app process listening on `0.0.0.0` at the configured internal port;
- a predictable health-check endpoint.

Coolify can build an application from a Dockerfile stored in the Git repository. Configure the correct repository branch, base directory, Dockerfile path and exposed port. Keep Docker build output clean of secrets.

## 8. Database migrations and release order

Recommended deployment process:

1. Merge the reviewed code and Drizzle migration files into the production branch.
2. Create/verify a recent PostgreSQL backup before any risky or destructive migration.
3. Run the migration command as a controlled release step using `MIGRATION_DATABASE_URL` (not the runtime credential).
4. Review migration output and confirm the schema version is current.
5. Deploy the compatible Next.js application through Coolify.
6. Wait for the health check and inspect application logs.
7. Verify login, Admin provisioning, member activation, QR check-in, token check-in, permission image upload/view and reports.
8. Verify scheduled tasks are enabled and have a successful test execution.

Use additive/expand-contract migrations for changes that need more than one release. Do not run `drizzle-kit push` or an unreviewed schema-sync command against production.

## 9. Persistent evidence storage

For the MVP, use a Coolify persistent volume mounted at the application's private upload directory (example: `/app/data/uploads`).

- Never store evidence photos under the container's ephemeral filesystem or Next.js `public/` directory.
- The app must generate random filenames and store only relative file paths in PostgreSQL.
- An authenticated server route must authorize the member/admin before streaming a file.
- Configure a size limit and validate MIME plus file signature.
- Back up the volume independently; a PostgreSQL dump does not contain uploaded image files.
- Test file permissions from inside the running app container after the mount is configured.

This single-VPS approach is suitable for an initial single app instance. If multiple app instances or a second VPS are introduced, move files to shared S3-compatible object storage (self-hosted MinIO or an external provider) rather than assuming a local Docker volume is shared.

## 10. Coolify scheduled tasks

Create scheduled tasks that execute commands inside the deployed application container. Example command names are illustrative and must match the actual scripts in the repository:

```bash
npm run jobs:finalize-sessions
npm run jobs:generate-recurring-meetings
npm run jobs:cleanup-expired-tokens
```

Suggested cadence:

- Session finalization: every minute, with idempotent database guards.
- Recurring occurrence generation: daily or a few times per day, generating only the missing future horizon.
- Expired-code cleanup: daily.

Set the Coolify task/server timezone intentionally. The application must validate meeting windows using absolute timestamps stored as `timestamptz`; do not rely on the scheduler's local wall-clock alone. Use a PostgreSQL advisory lock or a row-locking strategy so overlapping executions do not process the same items concurrently.

## 11. PostgreSQL backups and restore

Configure Coolify's database backup schedule:

- Use a daily backup as a reasonable starting point for an internal MVP; increase frequency if the acceptable data-loss window is shorter.
- Set retention based on available storage and team requirements.
- Send a copy to an off-server destination such as S3-compatible storage, SFTP or WebDAV.
- Back up the evidence upload volume separately to an off-server destination.
- Keep encryption and access credentials separate from the production database credentials.

A backup job completing successfully does not prove that the backup can be restored. Periodically restore PostgreSQL to a disposable database instance, restore a sample of the evidence volume and verify that the app can read both database rows and corresponding photo files.

Document:
- backup frequency and retention;
- off-site destination and access owner;
- PostgreSQL major version;
- restore steps;
- target recovery time and acceptable data-loss window;
- most recent successful restore-test date.

## 12. Health checks, logs and monitoring

- Configure an application health endpoint that verifies the web process is responsive; optionally add a deeper internal readiness check for database connectivity.
- Use Coolify's PostgreSQL health check and monitor its resource usage.
- Review deployment logs after every release.
- Monitor disk space, memory, CPU, PostgreSQL storage growth and upload-volume growth.
- Configure alerts if the VPS provider/Coolify monitoring supports them; at minimum, define a recurring manual check.
- Avoid logging passwords, cookies, activation tokens, QR/token plaintext, SMTP credentials, database connection strings or private evidence.

## 13. Rollback and recovery

- Keep the previous known-good image/build available where the deployment flow supports it.
- Prefer backward-compatible schema migrations so the previous app build can still run during rollback.
- If a migration is destructive, back up first and write a tested restore/forward-fix plan; an app rollback alone does not reverse database changes.
- If the VPS is lost, provision a replacement VPS, install Coolify, recreate the app/database resources and restore PostgreSQL plus the evidence volume from off-site backups.
- Validate member login, a historical attendance record and an evidence photo after recovery.

## 14. Go-live checklist

- [ ] Domain DNS points to the VPS.
- [ ] HTTPS certificate is active.
- [ ] Coolify control access is restricted.
- [ ] PostgreSQL resource is healthy and uses a pinned major version.
- [ ] PostgreSQL is not publicly exposed on port `5432`.
- [ ] App uses the internal PostgreSQL URL.
- [ ] App runtime credential is not a database superuser.
- [ ] Migration credential is separate and not exposed to the browser.
- [ ] `BETTER_AUTH_SECRET` is strong and server-only.
- [ ] Admin bootstrap is complete; public self-registration is disabled.
- [ ] SMTP activation/password-reset email works.
- [ ] Upload directory is mounted as persistent storage.
- [ ] Evidence files are not publicly addressable.
- [ ] Static QR and backup-token validation tests pass.
- [ ] Duplicate/concurrent check-in tests pass.
- [ ] Permission approval/rejection and streak rules pass.
- [ ] Coolify scheduled tasks run successfully and idempotently.
- [ ] PostgreSQL backups are scheduled and copied off-server.
- [ ] Evidence-volume backups are scheduled separately.
- [ ] A restore test has been completed and documented.
- [ ] Monitoring/operational ownership is assigned.

## 15. Official Coolify references

- [PostgreSQL resource](https://coolify.io/docs/databases/postgresql)
- [Database backups](https://coolify.io/docs/databases/backups)
- [Application persistent storage](https://coolify.io/docs/applications/configuration/persistent-storage)
- [Dockerfile deployments](https://coolify.io/docs/applications/builds/dockerfile)
- [Scheduled Tasks](https://coolify.io/docs/applications/operations/scheduled-tasks)
- [Better Auth installation and database adapters](https://better-auth.com/docs/installation)
- [Better Auth Admin plugin](https://better-auth.com/docs/plugins/admin)
