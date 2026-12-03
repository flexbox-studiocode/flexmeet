# FlexBox Attendance — Planning Package

**Version:** 1.1 (Draft)  
**Product:** Internal attendance management for the FlexBox team  
**Platform:** Responsive web application  
**Database:** Self-managed PostgreSQL on a VPS  
**Deployment:** Coolify on the FlexBox VPS

## Product decisions

- Responsive web application for Member and Admin.
- Both one-time meetings and recurring meeting series.
- Admin creates member accounts manually; public self-registration is disabled.
- Members activate an admin-created account and set their own password.
- Static QR remains the same during an attendance session, with admin-configurable opening/closing time and credential expiry.
- Meeting-specific backup token is available when QR scanning fails.
- Permission request requires a clear reason, supports optional description/photo, and must be approved by an admin.
- Streak counts actual attendance only. Both present and late attendance increment it. Approved permission, pending review once the meeting outcome is due, and absence break it. Cancelled and explicitly excluded meetings do not affect streak.

## Recommended stack

- Next.js App Router + TypeScript.
- Tailwind CSS and an accessible UI component system such as shadcn/ui.
- Better Auth for email/password authentication and database-backed sessions; public self-sign-up disabled and accounts provisioned by Admin.
- Drizzle ORM for PostgreSQL queries, schema definitions and versioned migrations.
- PostgreSQL hosted on the VPS as a standalone Coolify database resource.
- Private persistent volume on the VPS for MVP permission evidence uploads; never expose the upload directory publicly.
- Coolify for Docker-based application deployment, domain/TLS routing, scheduled tasks, health checks and PostgreSQL backup scheduling.

Supabase and Vercel are not part of the selected deployment architecture. PostgreSQL is self-managed through Coolify; the web application connects to it over Coolify's private Docker network.

## Documents

- `PRD.md` — product requirements, scope, confirmed decisions, business rules and acceptance criteria.
- `DATABASE_DESIGN.md` — PostgreSQL logical schema, constraints, transaction rules, authorization, file storage and backup strategy.
- `SYSTEM_ARCHITECTURE.md` — application architecture, backend services, security and VPS/Coolify topology.
- `USER_FLOWS.md` — Member and Admin workflows.
- `DEPLOYMENT_GUIDE.md` — deployment plan for a VPS managed by Coolify.

## Suggested review order

1. Review product rules in `PRD.md`.
2. Review entities and integrity rules in `DATABASE_DESIGN.md`.
3. Review application/security/deployment architecture in `SYSTEM_ARCHITECTURE.md`.
4. Review interaction scenarios in `USER_FLOWS.md`.
5. Use `DEPLOYMENT_GUIDE.md` as the production deployment checklist.

## Important implementation notes

These documents are planning specifications, not finished application code or executable production migrations. Pin dependency versions, generate and review Better Auth schema for the installed version, write Drizzle migrations, configure a restricted PostgreSQL runtime role, test authorization and check-in concurrency, and verify both database and file-volume restores before production use.
