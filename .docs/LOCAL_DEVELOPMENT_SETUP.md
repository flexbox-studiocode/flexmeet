# Local Development Setup

FlexMeet local profile uses real HTTP backend and isolated PostgreSQL cluster.

- PostgreSQL data: `.data/pg-local`
- Port: `5433`
- Database: `flexmeet_local`
- Runtime role: `flexmeet_app`
- Migration role: `flexmeet_migrator`
- Environment: `.env.local` (gitignored)
- Seed password file: `.data/flexmeet-seed.env` (gitignored)

## Start database

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' -D .data\pg-local -l .data\pg-local\logfile -o "-c listen_addresses=localhost -p 5433" start
```

## Apply schema

```powershell
npm run db:migrate
```

## Seed five local accounts

Load `.data\flexmeet-seed.env` into current PowerShell session, then run:

```powershell
Get-Content .data\flexmeet-seed.env | Where-Object { $_ -match '^FLEXMEET_SEED_' } | ForEach-Object { $k,$v = $_ -split '=',2; Set-Item -Path "Env:$k" -Value $v }
npm run db:seed:local
```

Seed refuses non-local hosts, production mode, and database names not starting with `flexmeet`. It does not truncate or delete business data.

## Run app

```powershell
npm run dev
```

Real backend requires `NEXT_PUBLIC_USE_MOCK_API=false`.
