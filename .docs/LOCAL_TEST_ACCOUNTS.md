# Local Test Accounts

Five FlexMeet accounts exist in `flexmeet_local`. All active, password hashed with Better Auth scrypt.

| Role | Email | Name | Member code |
| --- | --- | --- | --- |
| admin | adit@flexboxstudio.site | Adit | — |
| member | rainer@flexboxstudio.site | Rainer | FB-0001 |
| member | kiandra@flexboxstudio.site | Kiandra | FB-0002 |
| member | fakhri@flexboxstudio.site | Fakhri | FB-0003 |
| member | bima@flexboxstudio.site | Bima | FB-0004 |

## Passwords

Passwords are generated locally and stored only in untracked `.data/flexmeet-seed.env` (variable names `FLEXMEET_SEED_<NAME>_PASSWORD`). They are never committed, printed in logs, or passed via CLI arguments.

To inspect them locally:

```powershell
Get-Content .data\flexmeet-seed.env
```

To rotate any account, edit `.data\flexmeet-seed.env`, re-export variables, and re-run:

```powershell
Get-Content .data\flexmeet-seed.env | Where-Object { $_ -match '^FLEXMEET_SEED_' } | ForEach-Object { $k,$v = $_ -split '=',2; Set-Item -Path "Env:$k" -Value $v }
npm run db:seed:local
```

## Verification

```powershell
$env:PGPASSWORD='flexmeet_local_app'
& 'C:\Program Files\PostgreSQL\18\bin\psql.exe' -h 127.0.0.1 -p 5433 -U flexmeet_app -d flexmeet_local -c 'select email, role from "user" order by email;'
```

Expected: exactly 5 rows (1 admin, 4 members). No demo accounts such as `admin@flexbox.local` or `nara@example.com`.
