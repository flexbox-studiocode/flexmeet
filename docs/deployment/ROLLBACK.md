# Rollback — FlexMeet Production

## Before First Deployment

- Previous image tag recorded.
- Coolify application configuration recorded.
- Database backed up (`flexmeet_production`).
- Planned migrations recorded (3 files applied).

## If Deployment Fails

1. Analyze error from deployment logs (`/api/v1/deployments/{uuid}` or Coolify UI).
2. Do not delete the database.
3. Do not delete persistent storage (`/app/.data/evidence`).
4. Roll back to the previous application image via Coolify → Applications → Rollback images / deploy previous image.
5. Check schema compatibility: if new migrations were already applied and are not reversible, do NOT run database downgrade; migrate forward instead.
6. Document rollback in deployment log.

## Non-Reversible Migrations

This project uses Drizzle migrations; database downgrade is not automatic. Roll back the application only; leave schema at latest applied version and apply forward migrations once the app issue is fixed.
