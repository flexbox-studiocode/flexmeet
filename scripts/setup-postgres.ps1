<#
.SYNOPSIS
  One-time FlexMeet local PostgreSQL provisioning (run as Administrator).

.DESCRIPTION
  Creates the FlexMeet database, the least-privilege runtime role
  (flexmeet_app) and the migration role (flexmeet_migrator), then verifies the
  privilege matrix.

  Safety rules baked in:
    * Only ever touches the `flexmeet_db` database and the two FlexMeet roles.
    * Never changes the `postgres` superuser password.
    * Never drops/alters unrelated databases (FlexKas, flexboard_db, school_db...).
    * Idempotent: safe to re-run.

.PARAMETER AppPassword
  Password for the flexmeet_app role (runtime).

.PARAMETER MigratorPassword
  Password for the flexmeet_migrator role (schema owner).

.EXAMPLE
  .\scripts\setup-postgres.ps1 -AppPassword '...' -MigratorPassword '...'
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$AppPassword,
  [Parameter(Mandatory = $true)][string]$MigratorPassword,
  [string]$DbName = "flexmeet_db",
  [string]$AppRole = "flexmeet_app",
  [string]$MigratorRole = "flexmeet_migrator",
  [string]$PgBin = "C:\Program Files\PostgreSQL\18\bin",
  [string]$PgData = "C:\Program Files\PostgreSQL\18\data",
  [string]$PgHostAddr = "127.0.0.1",
  [int]$PgPort = 5432
)

$ErrorActionPreference = "Stop"

function Assert-Admin {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "This script must be run from an elevated (Administrator) PowerShell session."
  }
}

function Get-Psql {
  $psql = Join-Path $PgBin "psql.exe"
  if (-not (Test-Path $psql)) { throw "psql.exe not found at $psql" }
  return $psql
}

function Assert-SuperuserConnection($psql) {
  # Probe with the postgres superuser; the password is read from the standard
  # PGPASSWORD environment variable by the operator (never stored by us).
  & $psql -h $PgHostAddr -p $PgPort -U postgres -d postgres -w -c "SELECT 1" *> $null
  if ($LASTEXITCODE -ne 0) {
    throw @"
Cannot connect as the 'postgres' superuser to $PgHostAddr`:$PgPort.

Set the superuser password for THIS PowerShell session only, then re-run:

    `$env:PGPASSWORD = '<your postgres superuser password>'
    .\scripts\setup-postgres.ps1 -AppPassword '<app pw>' -MigratorPassword '<migrator pw>'
    Remove-Item Env:\PGPASSWORD

This script never changes the postgres password.
"@
  }
}

function Invoke-Sql($psql, [string]$database, [string]$sql) {
  $out = & $psql -h $PgHostAddr -p $PgPort -U postgres -d $database -w -v ON_ERROR_STOP=1 -t -A -c $sql 2>&1
  if ($LASTEXITCODE -ne 0) {
    throw "SQL failed on database '$database':`n$sql`n---`n$out"
  }
  return $out
}

function Quote-Literal([string]$value) {
  return "'" + $value.Replace("'", "''") + "'"
}

Assert-Admin
$psql = Get-Psql
Assert-SuperuserConnection $psql

Write-Host "==> Backing up pg_hba.conf" -ForegroundColor Cyan
$hba = Join-Path $PgData "pg_hba.conf"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
Copy-Item $hba "$hba.$stamp.bak" -Force

Write-Host "==> Ensuring FlexMeet roles exist" -ForegroundColor Cyan
$roles = @(
  @{ Name = $AppRole; Password = $AppPassword },
  @{ Name = $MigratorRole; Password = $MigratorPassword }
)
foreach ($role in $roles) {
  $exists = (Invoke-Sql $psql "postgres" "SELECT 1 FROM pg_roles WHERE rolname = $(Quote-Literal $role.Name)").Trim()
  if ($exists -eq "1") {
    Write-Host "    role $($role.Name) already exists - updating password only"
    Invoke-Sql $psql "postgres" "ALTER ROLE ""$($role.Name)"" WITH LOGIN PASSWORD $(Quote-Literal $role.Password) NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS" | Out-Null
  }
  else {
    Write-Host "    creating role $($role.Name)"
    Invoke-Sql $psql "postgres" "CREATE ROLE ""$($role.Name)"" WITH LOGIN PASSWORD $(Quote-Literal $role.Password) NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS" | Out-Null
  }
}

Write-Host "==> Ensuring database $DbName exists (owner: $MigratorRole)" -ForegroundColor Cyan
$dbExists = (Invoke-Sql $psql "postgres" "SELECT 1 FROM pg_database WHERE datname = $(Quote-Literal $DbName)").Trim()
if ($dbExists -ne "1") {
  Invoke-Sql $psql "postgres" "CREATE DATABASE ""$DbName"" OWNER ""$MigratorRole"" ENCODING 'UTF8' TEMPLATE template0" | Out-Null
}
else {
  Write-Host "    database $DbName already exists - leaving its contents untouched"
}

Write-Host "==> Hardening schema privileges (revoke public CREATE)" -ForegroundColor Cyan
Invoke-Sql $psql $DbName "REVOKE ALL ON SCHEMA public FROM PUBLIC" | Out-Null
Invoke-Sql $psql $DbName "ALTER SCHEMA public OWNER TO ""$MigratorRole""" | Out-Null
Invoke-Sql $psql $DbName "GRANT USAGE ON SCHEMA public TO ""$AppRole""" | Out-Null
Invoke-Sql $psql $DbName "GRANT CONNECT ON DATABASE ""$DbName"" TO ""$AppRole""" | Out-Null
# Runtime role: DML only. No DDL, no TRUNCATE, no sequence ownership.
Invoke-Sql $psql $DbName "ALTER DEFAULT PRIVILEGES FOR ROLE ""$MigratorRole"" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ""$AppRole""" | Out-Null
Invoke-Sql $psql $DbName "ALTER DEFAULT PRIVILEGES FOR ROLE ""$MigratorRole"" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ""$AppRole""" | Out-Null
Invoke-Sql $psql $DbName "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ""$AppRole""" | Out-Null
Invoke-Sql $psql $DbName "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ""$AppRole""" | Out-Null

Write-Host "==> Ensuring scoped pg_hba.conf rules (localhost only)" -ForegroundColor Cyan
$hbaContent = Get-Content $hba -Raw
$hbaNormalized = $hbaContent -replace '\s+', ' '
$rules = @(
  "host    $DbName    $AppRole    127.0.0.1/32    scram-sha-256",
  "host    $DbName    $MigratorRole    127.0.0.1/32    scram-sha-256",
  "host    $DbName    $AppRole    ::1/128    scram-sha-256",
  "host    $DbName    $MigratorRole    ::1/128    scram-sha-256"
)
$missing = @()
foreach ($rule in $rules) {
  $normalized = ($rule -replace '\s+', ' ')
  if ($hbaNormalized -notmatch [regex]::Escape($normalized)) { $missing += $rule }
}
if ($missing.Count -gt 0) {
  $block = "`r`n# FlexMeet (added by scripts/setup-postgres.ps1)`r`n" + ($missing -join "`r`n") + "`r`n"
  Add-Content -Path $hba -Value $block -NoNewline
  Write-Host "    appended $($missing.Count) rule(s) to pg_hba.conf"
}
else {
  Write-Host "    pg_hba.conf already contains the FlexMeet rules"
}

Write-Host "==> Reloading PostgreSQL configuration" -ForegroundColor Cyan
& (Join-Path $PgBin "pg_ctl.exe") reload -D $PgData
if ($LASTEXITCODE -ne 0) {
  throw "pg_ctl reload failed. Restart the 'postgresql-x64-18' service manually to apply pg_hba.conf."
}

Write-Host "==> Verifying role privilege matrix" -ForegroundColor Cyan
$checks = @(
  @{ Label = "flexmeet_app is NOT superuser"; Sql = "SELECT NOT rolsuper FROM pg_roles WHERE rolname='$AppRole'" },
  @{ Label = "flexmeet_app cannot create databases"; Sql = "SELECT NOT rolcreatedb FROM pg_roles WHERE rolname='$AppRole'" },
  @{ Label = "flexmeet_app cannot create roles"; Sql = "SELECT NOT rolcreaterole FROM pg_roles WHERE rolname='$AppRole'" },
  @{ Label = "flexmeet_migrator is NOT superuser"; Sql = "SELECT NOT rolsuper FROM pg_roles WHERE rolname='$MigratorRole'" },
  @{ Label = "public schema owned by migrator"; Sql = "SELECT pg_get_userbyid(nspowner) = '$MigratorRole' FROM pg_namespace WHERE nspname='public'" },
  @{ Label = "PUBLIC has no CREATE on public schema"; Sql = "SELECT NOT has_schema_privilege('public','public','CREATE')" }
)
foreach ($check in $checks) {
  $value = (Invoke-Sql $psql $DbName $check.Sql).Trim()
  if ($value -ne "t") { throw "Privilege check failed: $($check.Label)" }
  Write-Host "    OK  $($check.Label)" -ForegroundColor Green
}

Write-Host ""
Write-Host "PostgreSQL is ready. Next steps:" -ForegroundColor Cyan
Write-Host "  1. Put the connection strings in .env.local:"
Write-Host "       DATABASE_URL=postgres://$AppRole`:<app pw>`@127.0.0.1:$PgPort/$DbName"
Write-Host "       MIGRATION_DATABASE_URL=postgres://$MigratorRole`:<migrator pw>`@127.0.0.1:$PgPort/$DbName"
Write-Host "  2. Apply versioned migrations as the migration role:"
Write-Host "       npm run db:migrate"
Write-Host "  3. Seed the admin account + demo data:"
Write-Host "       npm run db:seed"
