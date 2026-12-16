# Database Migration

## Roles

- `MIGRATION_DATABASE_URL` uses the migration role (DDL).
- `DATABASE_URL` uses the restricted runtime role.
- Never run application traffic under the migration role.

## Adding migration

1. Edit schema files under `src/lib/db/schema/`.
2. Generate migration: `npm run db:generate`.
3. Inspect generated SQL. Migrations must be additive/backward-compatible: no dropped columns, no destructive changes without backup.
4. Commit SQL and `meta/` journal/snapshot together.
5. Apply: `npm run db:migrate`.

## Leave request migration (`0001_leave_request_period`)

- Adds `leave_request_type` enum.
- Makes `leave_requests.meeting_id` nullable.
- Adds `request_type` (default `meeting`), `start_date`, `end_date`.
- Adds overlap lookup index.
- Adds check constraint enforcing meeting-vs-period shape.

Existing rows receive `request_type = 'meeting'` and keep `meeting_id`. No data reset.

### Verification

```bash
npm run db:migrate
psql "$DATABASE_URL" -c "\\d leave_requests"
psql "$DATABASE_URL" -c "select count(*) from leave_requests where request_type is null"
```

## Rollback

Drizzle does not auto-rollback. Use database backup or restore snapshot. Migration downgrade requires an explicit prepared SQL change, not an ad-hoc `DROP COLUMN`, because applied data may rely on the new shape.
