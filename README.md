# FlexMeet — Absensi Internal FlexBox

Aplikasi web absensi pertemuan internal tim **FlexBox**. Satu aplikasi Next.js
(App Router) dengan dua pengalaman berbasis peran:

- **Member** — check-in lewat QR statis / token cadangan 8 digit, rekap kehadiran,
  streak, pengajuan izin, dan profil.
- **Admin** — kelola anggota, pertemuan sekali & seri berulang, sesi absensi
  (QR + token), koreksi kehadiran, persetujuan izin, laporan, dan pengaturan.

> **Status repo:** sudah **full-stack**. Frontend lengkap + backend nyata
> (Next.js API routes, Better Auth, Drizzle ORM, PostgreSQL 18). Lapisan data
> frontend bisa diganti antara **mock** (tanpa backend) dan **HTTP** (backend
> asli di repo ini).

Stack produksi menurut dokumen perencanaan: **tanpa Supabase/Firebase/Vercel**.
PostgreSQL dikelola sendiri (VPS + Coolify), upload bukti disimpan di volume
privat, bukan `public/`.

---

## Daftar Isi

1. [Fitur](#fitur)
2. [Tech Stack](#tech-stack)
3. [Arsitektur](#arsitektur)
4. [Struktur Folder](#struktur-folder)
5. [Routing & Halaman](#routing--halaman)
6. [API Endpoint](#api-endpoint)
7. [Model Data](#model-data)
8. [Alur Bisnis](#alur-bisnis)
9. [Keamanan](#keamanan)
10. [Cara Menjalankan Proyek](#cara-menjalankan-proyek)
11. [Environment Variables](#environment-variables)
12. [Script npm](#script-npm)
13. [Testing](#testing)
14. [Deployment](#deployment)
15. [Troubleshooting](#troubleshooting)
16. [Dokumentasi](#dokumentasi)
17. [Lisensi](#lisensi)

---

## Fitur

### Member

- **Beranda** — sapaan, pertemuan aktif, status sesi, streak saat ini, persentase
  kehadiran, aksi cepat.
- **Scan QR** — aktivasi kamera (`getUserMedia`), tombol simulasi scan, state
  error khusus: kamera ditolak, sudah check-in, sesi ditutup, akses terbatas.
- **Input Token** — input token cadangan, validasi inline, state token
  kedaluwarsa, redirect ke halaman sukses.
- **Rekap Absensi** — riwayat pertemuan, status, waktu, metode check-in.
- **Streak** — current streak, longest streak, dan riwayat pertemuan terakhir.
- **Izin & Riwayat** — daftar pengajuan, detail, form pengajuan baru (alasan
  wajib, deskripsi opsional, bukti foto opsional), pembatalan.
- **Profil** — edit nama/email, ubah kata sandi, logout.
- **Check-in sukses** — status, waktu, metode, streak baru.

### Admin

- **Dashboard** — KPI anggota, kehadiran hari ini, pertemuan mendatang, izin
  menunggu.
- **Pertemuan** — daftar pertemuan (hapus/batalkan lewat dialog konfirmasi),
  form buat pertemuan sekali/seri berulang dengan bagian Informasi, Jadwal,
  Pengaturan check-in, Peserta, dan Ringkasan; peserta dipilih eksplisit lewat
  pencarian + pilih semua hasil + hapus pilihan.
- **Kontrol Absensi** — buka/tutup sesi, QR asli yang bisa dipindai, regenerate
  QR, generate/sembunyikan token cadangan, statistik check-in, dialog konfirmasi
  tutup sesi + hasil akhir.
- **Anggota** — daftar/filter anggota, buat akun (status `invited`), detail
  anggota, tangguhkan/aktifkan kembali.
- **Rekap Kehadiran** — tabel record per pertemuan, koreksi status dengan alasan
  wajib, log audit koreksi.
- **Pengajuan Izin** — antrean izin, detail alasan + bukti, setujui/tolak dengan
  catatan.
- **Laporan** — ringkasan kehadiran, tren per rentang, laporan per anggota.
- **Pengaturan** — zona waktu, default jendela check-in, batas terlambat,
  panjang token.

---

## Tech Stack

| Kategori | Teknologi |
|---|---|
| Framework | Next.js `^15.3.2` (App Router) |
| UI | React `^19.1.0`, Tailwind CSS `^4.1.5` |
| Bahasa | TypeScript `^5.8.3` (strict) |
| Form & validasi | `react-hook-form` `^7.56.3`, `zod` `^3.24.4`, `@hookform/resolvers` |
| Ikon | `lucide-react` `^0.511.0` |
| QR | `qrcode` `^1.5.4` (SVG, warna navy) |
| Auth | Better Auth `^1.7.30` (email+password, Admin plugin) |
| ORM | Drizzle ORM `^0.45.4` + `drizzle-kit` `^0.31.11` |
| Database | PostgreSQL 18 (`postgres` driver `^4.3.0`) |
| Unit test | Vitest `^3.1.3` |
| E2E test | Playwright `^1.52.0` |
| Lint | ESLint 9 + `eslint-config-next` |

---

## Arsitektur

```mermaid
flowchart TD
    P["app/**/page.tsx (UI)"] --> C[FlexMeetContext]
    C --> F[flexMeetService facade]
    F -->|NEXT_PUBLIC_USE_MOCK_API != "false"| M[MockFlexMeetService]
    F -->|NEXT_PUBLIC_USE_MOCK_API = "false"| H[HttpFlexMeetService]
    M --> L[(localStorage)]
    H --> R["/api/* Next.js routes"]
    R --> SV["server/* service layer"]
    SV --> DB[("PostgreSQL 18")]
    R --> BA[Better Auth]
    SV --> EV[("UPLOAD_DIR evidence")]
```

- **Satu kontrak layanan** di `src/lib/api/contracts.ts` (`FlexMeetService` + semua
  DTO). UI tidak tahu apakah data berasal dari mock atau HTTP.
- **Facade** di `src/lib/api/service.ts` memilih implementasi saat module dimuat:
  `useMock = NEXT_PUBLIC_USE_MOCK_API !== "false"` — hanya string `"false"` yang
  mengaktifkan HTTP.
- **Mock** menyimpan snapshot state ke `localStorage` (key
  `flexmeet_frontend_mock_state_v1`) dan memakai seed saat pertama dibuka.
- **Context** (`src/context/FlexMeetContext.tsx`) memegang snapshot, sesi aktif,
  toast, dan membungkus aksi layanan dengan `refresh()`.
- **Backend nyata**:
  - `src/app/api/**` — route handler Next.js (Zod → service → Drizzle).
  - `src/server/**` — service layer (auth, sessions, check-in, streak, evidence,
    audit, serialize, rate-limit).
  - `src/lib/db/**` — koneksi Drizzle + schema + migrasi.
  - `src/lib/auth.ts` — instans Better Auth.
- **Logika domain murni** (tidak bergantung React, dipakai frontend & backend):
  `src/lib/streak.ts`, `src/lib/recurrence.ts`, `src/lib/format.ts`,
  `src/lib/validation.ts`.

Aturan otorisasi: setiap mutasi me-resolve aktor dari cookie sesi di server
(`getActor` / `requireAdmin`). Klien tidak pernah dipercaya untuk role/scope.
Tidak ada `middleware.ts`; proteksi halaman bersifat client-side redirect,
proteksi data bersifat server-side.

---

## Struktur Folder

```text
flexmeet/
├── public/images/                     # Logo FlexBox (wordmark + mark)
├── scripts/
│   ├── setup-postgres.ps1             # Provisioning role + DB lokal (Windows)
│   └── seed.ts                        # Seed admin + member + settings (idempoten)
├── src/
│   ├── app/
│   │   ├── layout.tsx                 # Root layout + FlexMeetProvider + font Inter
│   │   ├── page.tsx                   # Redirect berbasis sesi & role
│   │   ├── globals.css                # Tailwind + design token FlexBox
│   │   ├── (auth)/                    # login, activate
│   │   ├── (member)/                  # dashboard, scan, token, attendance, streak,
│   │   │                              # permissions, profile, checkin/success
│   │   ├── (admin)/admin/             # dashboard, meetings, attendance, members,
│   │   │                              # records, permissions, reports, settings
│   │   └── api/                       # Route handler backend (lihat tabel API)
│   ├── components/
│   │   ├── layout/                    # AdminShell, MemberShell
│   │   └── ui/                        # Button, Card, Modal, QrCodeBox, StatusBadge, dll.
│   ├── context/FlexMeetContext.tsx    # State global + aksi + toast
│   ├── lib/
│   │   ├── api/                       # contracts, service facade, HTTP client
│   │   ├── db/                        # index (koneksi), schema/, migrations/
│   │   ├── auth.ts                    # Better Auth server instance
│   │   ├── format.ts                  # Formatter tanggal/waktu/label (WIB)
│   │   ├── recurrence.ts              # Generator jadwal berulang
│   │   ├── streak.ts                  # Kalkulasi streak
│   │   ├── types.ts                   # Tipe domain
│   │   └── validation.ts              # Schema Zod
│   ├── mocks/
│   │   ├── mockService.ts             # Implementasi mock + localStorage
│   │   └── seed.ts                    # Data demo lengkap (mode mock)
│   └── server/                        # Service layer backend (server-only)
│       ├── audit.ts crypto.ts errors.ts evidence.ts http.ts meetings.ts
│       ├── rate-limit.ts serialize.ts sessions.ts snapshot.ts streak.ts time.ts
├── tests/
│   ├── unit/                          # streak, recurrence, crypto, serialize, validation
│   ├── integration/db.test.ts         # uji akses DB (butuh DATABASE_URL)
│   ├── stubs/server-only.ts           # stub untuk Vitest
│   └── e2e/flexmeet.spec.ts           # Journey Member, Admin, audit responsive
├── .docs/                             # Dokumentasi operasional & integrasi
├── .FlexMeet_planning/                # PRD, arsitektur, DB, user flow, deployment
├── Dockerfile                         # Image produksi (node:22-alpine)
├── drizzle.config.ts                  # Konfigurasi Drizzle Kit
├── .env.example                       # Template environment
├── next.config.ts                     # images.unoptimized = true
├── playwright.config.ts               # E2E (memaksa mock mode untuk dev server)
├── vitest.config.ts                   # Unit + integration
└── package.json
```

---

## Routing & Halaman

### Publik / Auth

| Route | Fungsi |
|---|---|
| `/` | Redirect: belum login → `/login`, admin → `/admin/dashboard`, member → `/dashboard` |
| `/login` | Form login (email + kata sandi, toggle tampilkan sandi) |
| `/activate` | Aktivasi akun yang dibuat admin (`?email=&token=`) |

### Member

| Route | Fungsi |
|---|---|
| `/dashboard` | Beranda member |
| `/scan` | Scan QR kamera / simulasi |
| `/token` | Input token cadangan |
| `/checkin/success` | Hasil check-in |
| `/attendance` | Rekap kehadiran |
| `/streak` | Streak & riwayat |
| `/permissions` | Daftar izin |
| `/permissions/new` | Form pengajuan izin |
| `/permissions/submitted` | Konfirmasi pengajuan |
| `/permissions/[id]` | Detail izin |
| `/profile` | Profil |
| `/profile/password` | Ubah kata sandi |

### Admin

| Route | Fungsi |
|---|---|
| `/admin/dashboard` | Ringkasan operasional |
| `/admin/meetings` | Daftar pertemuan + seri |
| `/admin/meetings/new` | Buat pertemuan sekali / seri berulang |
| `/admin/meetings/[id]/participants` | Kelola peserta |
| `/admin/attendance` | Kontrol sesi (QR, token, statistik, tutup sesi) |
| `/admin/attendance/open` | Buka sesi + atur jendela check-in |
| `/admin/members` | Daftar anggota |
| `/admin/members/new` | Buat akun anggota |
| `/admin/members/[id]` | Detail + suspend/reactivate |
| `/admin/records` | Rekap kehadiran per pertemuan |
| `/admin/records/[recordId]/correct` | Koreksi kehadiran |
| `/admin/records/logs` | Log koreksi/audit |
| `/admin/permissions` | Antrean izin |
| `/admin/permissions/[id]` | Tinjau izin |
| `/admin/reports` | Laporan agregat |
| `/admin/reports/members` | Laporan per anggota |
| `/admin/settings` | Pengaturan sistem |

---

## API Endpoint

Semua body divalidasi Zod. Error dikembalikan sebagai `{ code, message }`.

### Auth & profil

| Method | Endpoint | Catatan |
|---|---|---|
| `GET` | `/api/bootstrap` | Snapshot sesi + data sesuai role (member hanya data miliknya) |
| `POST` | `/api/bootstrap` | No-op reset demo (admin only, tidak menghapus data) |
| `POST` | `/api/auth/sign-in/email` | `{ email, password }` → `AuthSession`; tolak `suspended`/`invited` |
| `POST` | `/api/auth/activate` | `{ email, password, token? }` → aktivasi satu kali + sesi |
| `POST` | `/api/auth/sign-out` | Revoke sesi & hapus cookie |
| `PATCH` | `/api/member/profile` | `{ name, email }` → update profil sendiri |
| `POST` | `/api/auth/change-password` | `{ currentPassword, newPassword }` |
| `POST` | `/api/auth/demo/admin` | Login demo admin (butuh `ALLOW_DEMO_LOGIN=true`, non-produksi) |
| `POST` | `/api/auth/demo/member` | Login demo member (idem) |
| `*` | `/api/auth/[...all]` | Handler native Better Auth |
| `GET` | `/api/health` | Liveness/readiness DB (`{ status, database }`) |

### Member: check-in & izin

| Method | Endpoint | Catatan |
|---|---|---|
| `POST` | `/api/attendance/check-in/qr` | `{ qrCredential, meetingId? }` → `CheckinResult` |
| `POST` | `/api/attendance/check-in/token` | `{ token, meetingId? }` → `CheckinResult` |
| `POST` | `/api/permissions` | `{ meetingId, reason, description?, evidencePreviewUrl? }` (bukti base64 data URL) |
| `POST` | `/api/permissions/[id]/withdraw` | Batalkan pengajuan `pending` milik sendiri |
| `GET` | `/api/evidence/[id]` | Stream bukti (hanya pemilik atau admin) |

### Admin

| Method | Endpoint | Catatan |
|---|---|---|
| `POST` | `/api/admin/members` | Buat user + profil + token aktivasi (7 hari, sekali pakai) |
| `PATCH` | `/api/admin/members/[id]` | Update nama/email/kode anggota |
| `PATCH` | `/api/admin/members/[id]/status` | `{ status: "active" \| "suspended" }`, hapus sesi saat suspend |
| `POST` | `/api/admin/meetings` | Pertemuan sekali + peserta + sesi `not_open` |
| `POST` | `/api/admin/meeting-series` | Seri + occurrence (maks 8 per pembuatan) + roster |
| `PUT` | `/api/admin/meetings/[id]/participants` | `{ participantIds }` |
| `*` | `/api/admin/meetings/[id]/session/[...action]` | `open`, `close`, `qr/regenerate`, `token`, `token/visibility` |
| `POST` | `/api/admin/attendance/[id]/correct` | `{ status, reason }` → audit + recompute streak |
| `POST` | `/api/admin/permissions/[id]/review` | `{ decision, reviewNote? }` → update izin + outcome + streak |
| `PUT` | `/api/admin/settings` | `{ timezone, checkinLeadMinutes, checkinCloseMinutes, lateAfterMinutes, backupTokenLength }` |

### Error code check-in yang dipetakan UI

`SESSION_CLOSED`, `SESSION_NOT_OPEN`, `ALREADY_CHECKED_IN`, `NOT_PARTICIPANT`,
`TOKEN_EXPIRED`, `TOKEN_INVALID`, `SUSPENDED`, `RATE_LIMITED`,
`ACCOUNT_NOT_ACTIVE`.

---

## Model Data

### Tabel domain (`src/lib/db/schema/app.ts`)

| Tabel | Ringkasan |
|---|---|
| `member_profiles` | Profil member: `member_code`, `account_status` (`invited`/`active`/`suspended`), `avatar_path` |
| `account_activation_tokens` | Token aktivasi sekali pakai (hash HMAC, 7 hari) |
| `meeting_series` | Template seri: recurrence rule, default time, durasi, default jendela check-in |
| `meetings` | Occurrence: `starts_at`, `ends_at`, `checkin_opens_at`, `checkin_closes_at`, `late_after`, status |
| `meeting_participants` | Roster per pertemuan (unik per meeting+user) |
| `attendance_sessions` | Satu sesi per pertemuan: status (`not_open`/`open`/`closed`), `backup_token_visible` |
| `attendance_codes` | QR & backup token: `secret_hash` (HMAC) + `secret_ciphertext` (AES-GCM), expiry, revoke |
| `attendance_code_attempts` | Audit percobaan check-in (sukses/gagal) |
| `attendance_records` | Satu record per meeting+user: status, metode, waktu, admin note |
| `leave_requests` | Izin: alasan, deskripsi, bukti, status workflow, reviewer |
| `member_streaks` | Snapshot streak per member |
| `audit_logs` | Jejak audit aksi admin |
| `system_settings` | Zona waktu, default jendela check-in, batas terlambat, panjang token |

### Tabel auth (`src/lib/db/schema/auth.ts`) — Better Auth

`user`, `session`, `account`, `verification` (skema Admin plugin).

### Tipe domain (`src/lib/types.ts`)

`UserAccount`, `MeetingSeries`, `Meeting`, `AttendanceSession`,
`AttendanceRecord`, `LeaveRequest`, `MemberStreak`, `AuditLog`,
`SystemSettings`, `AuthSession`, `CheckinResult`. Snapshot lengkap:
`FlexMeetStateSnapshot` (`src/lib/api/contracts.ts`).

Catatan:

- Status **izin** (`pending`/`approved`/`rejected`/`withdrawn`) terpisah dari
  status **kehadiran** (`present`/`late`/`pending_review`/`excused`/`absent`).
- `MemberStreak` **tidak** ada di snapshot HTTP; selalu dihitung dari meetings +
  records (dan dipersist di tabel `member_streaks` server-side).
- Semua timestamp `timestamptz` (UTC); zona aplikasi `Asia/Jakarta (WIB)`.

---

## Alur Bisnis

### 1. Autentikasi & aktivasi

- Admin membuat akun anggota → status `invited`, token aktivasi diterbitkan.
  Endpoint mengembalikan `activationUrl` + `activationToken` (belum ada SMTP).
- Anggota membuka tautan aktivasi, membuat password → status `active`.
- Login menolak akun `suspended` dan `invited`.
- Suspend menghapus seluruh sesi aktif member.
- Public self-registration **dinonaktifkan** (`disableSignUp = true`).

### 2. Pertemuan

- Pertemuan sekali disimpan sebagai satu `Meeting`.
- Seri berulang menghasilkan occurrence individual (default maksimum **8** per
  pembuatan) dengan roster & sesi masing-masing.
- Recurrence `weekly`/`monthly`; tanggal akhir bulan di-clamp (31 Jan → 28/29 Feb).
- Validasi jadwal (dipakai form **dan** API): semua waktu `HH:mm` 24 jam zona
  Asia/Jakarta, `checkinOpensAt <= startsAt < lateAfter <= checkinClosesAt < endsAt`.
  Check-in boleh dibuka sebelum rapat mulai dan batas terlambat boleh setelah
  rapat mulai, tetapi tidak boleh melewati jendela check-in. Tanggal lampau,
  format waktu tidak valid, selesai <= mulai, dan pertemuan lintas tengah malam
  ditolak dengan pesan yang jelas. Backend selalu memvalidasi ulang.

### 3. Sesi absensi

1. Admin membuka sesi → sesi `open`, pertemuan `ongoing`, jendela check-in diatur.
2. QR statis dibuat + backup token 8 digit diterbitkan (keduanya disimpan sebagai
   hash + ciphertext).
3. Admin dapat regenerate QR, generate/toggle token, atau memperbarui jendela.
4. Admin menutup sesi → QR & token dicabut, pertemuan `completed`, status akhir
   peserta ditetapkan otomatis:
   - sudah check-in → tetap `present` / `late`
   - izin `approved` → `excused`
   - izin `pending` → `pending_review`
   - tanpa check-in/izin → `absent`
5. Streak member yang terdampak dihitung ulang.

### 4. Check-in QR / token

Validasi server (berurutan):

1. Rate limit per member (10 percobaan/menit).
2. Credential cocok dengan kode aktif, belum dicabut, belum kedaluwarsa.
3. Sesi ada dan status `open`.
4. `meetingId` (jika dikirim) cocok dengan sesi.
5. Waktu server dalam jendela check-in.
6. User ada di `meeting_participants`.
7. Belum ada record `present`/`late` untuk pertemuan itu.
8. Server menentukan `present` vs `late` berdasarkan `late_after`.
9. Izin `pending` milik user otomatis di-`withdrawn` bila check-in berhasil.
10. Streak dihitung ulang dan dikembalikan (`newStreak`).

### 5. Izin

- Alasan wajib (min 4 karakter), deskripsi maks 500 karakter, bukti opsional
  (JPEG/PNG/WebP, maks 5 MB).
- Tidak boleh mengajukan izin bila sudah check-in pada pertemuan tersebut.
- Admin menyetujui → record kehadiran menjadi `excused`.
- Admin menolak setelah sesi ditutup → record menjadi `absent` (bila ada).
- Keputusan menyimpan reviewer, waktu, catatan, dan audit log.

### 6. Streak

Definisi: jumlah **pertemuan terhitung** yang dihadiri berurutan.

| Status kehadiran | Hitung streak? | Efek |
|---|---|---|
| `present` | Ya | +1 |
| `late` | Ya | +1 |
| `excused` | Tidak | Reset ke 0 |
| `pending_review` | Tidak | Reset ke 0 |
| `absent` | Tidak | Reset ke 0 |

Aturan tambahan: pertemuan `cancelled` diabaikan, `countsForStreak = false`
diabaikan, hanya pertemuan dengan user di `participantIds` yang dihitung,
pertemuan tanpa record final diabaikan.

### 7. Koreksi & audit

- Koreksi status wajib menyertakan alasan (min 5 karakter, BR-18).
- Setiap koreksi membuat entri `audit_logs` (`attendance.corrected`) berisi
  status lama/baru, aktor, dan alasan; streak dihitung ulang.
- Aksi lain yang diaudit: buat/suspend/reactivate anggota, approve/reject izin,
  buka/tutup sesi, regenerate QR, generate token.

---

## Keamanan

Ringkasan (detail lengkap: `.docs/SECURITY.md`):

- **Auth**: Better Auth email+password, sesi cookie DB-backed (`httpOnly`,
  `sameSite=lax`, `secure` di produksi). Password di-hash scrypt.
- **Otorisasi**: aktor selalu di-resolve server-side; route admin digrup di
  `/api/admin/*` dan dijaga `requireAdmin`. Member hanya akses datanya sendiri.
- **QR & token**: high-entropy, tidak pernah disimpan plaintext. HMAC-SHA256
  untuk verifikasi + AES-256-GCM untuk re-display admin, keduanya dari
  `BETTER_AUTH_SECRET`. Member selalu menerima `null`.
- **Validasi**: semua body via Zod; semua akses DB via Drizzle (parameterized).
- **Rate limit**: limiter in-memory fixed-window pada sign-in, activation,
  change-password, check-in (single-instance; lihat catatan `ponytail`).
- **Evidence**: disimpan di luar `public/` (`UPLOAD_DIR`), nama UUID acak,
  dicek MIME + magic bytes + batas 5 MB, disajikan lewat route terautentikasi.
- **Database**: role runtime `flexmeet_app` DML-only; role migrasi
  `flexmeet_migrator` pemilik skema. Autentikasi `scram-sha-256` lokalhost.
- **Transport**: hanya origin terpercaya (`TRUSTED_ORIGINS`) yang diizinkan.

---

## Cara Menjalankan Proyek

### Prasyarat

- **Node.js 20 LTS** atau lebih baru (Dockerfile pakai Node 22).
- npm.
- Koneksi internet saat `npm install` (font Inter via `next/font/google`).
- Untuk mode backend: **PostgreSQL 18** lokal (atau via Docker).
- Opsional: Chromium untuk E2E (`npx playwright install chromium`).

### Pilihan A — Mode Mock (paling cepat, tanpa database)

Cocok untuk melihat UI tanpa backend. Hanya butuh Node.

```powershell
cd "D:\Kiandra Gagah\Projek Gabut\flexmeet"
npm install
# Set mock mode (default benar, tetapi .env.local bisa berbeda)
Set-Content .env.local "NEXT_PUBLIC_USE_MOCK_API=true`nNEXT_PUBLIC_API_BASE_URL=/api`nNEXT_PUBLIC_DEFAULT_TIMEZONE=Asia/Jakarta"
npm run dev
```

Buka **http://localhost:3000**. Login memakai email akun mock (mis.
`nara@example.com` untuk member, `raka@flexbox.id` untuk admin; mode mock tidak
memeriksa kata sandi). Lihat [Akun & data demo mock](#akun--data-demo-mode-mock).

### Pilihan B — Full Backend (Better Auth + PostgreSQL)

1. **Siapkan PostgreSQL lokal** (PowerShell **Administrator**, sekali). Script
   membuat role least-privilege, database, dan konfigurasi `pg_hba`:

   ```powershell
   $env:PGPASSWORD = '<postgres superuser password>'
   .\scripts\setup-postgres.ps1 -AppPassword '<app-pw>' -MigratorPassword '<migrator-pw>'
   Remove-Item Env:\PGPASSWORD
   ```

   Detail & matriks privilege: `.docs/POSTGRESQL_LOCAL_SETUP.md`.

2. **Isi `.env.local`** (salin dari `.env.example`). Yang wajib:

   ```dotenv
   NEXT_PUBLIC_USE_MOCK_API=false
   NEXT_PUBLIC_API_BASE_URL=/api
   NEXT_PUBLIC_DEFAULT_TIMEZONE=Asia/Jakarta
   BETTER_AUTH_SECRET=<32+ byte random string>
   BETTER_AUTH_URL=http://localhost:3000
   APP_URL=http://localhost:3000
   DATABASE_URL=postgres://flexmeet_app:<pw>@127.0.0.1:5432/flexmeet_db
   MIGRATION_DATABASE_URL=postgres://flexmeet_migrator:<pw>@127.0.0.1:5432/flexmeet_db
   UPLOAD_DIR=.data/evidence
   ```

   Generate secret:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

   > `.env.local` sudah ada di working tree ini dan **gitignored**. Jangan commit.
   > Jika nilainya bocor, rotasi `BETTER_AUTH_SECRET` dan kedua password role.

3. **Migrasi + seed**:

   ```powershell
   npm run db:migrate      # menerapkan src/lib/db/migrations (pakai MIGRATION_DATABASE_URL)
   npm run db:seed:local   # membuat 5 akun FlexBox lokal (password dari env, tidak dicetak)
   ```

   `db:seed:local` hanya jalan untuk host loopback, database bernama `flexmeet*`,
   dan `NODE_ENV` bukan `production`; ia tidak menghapus data. Password dibaca
   dari `FLEXMEET_SEED_<NAMA>_PASSWORD`. Lihat `.docs/LOCAL_TEST_ACCOUNTS.md`.

4. **Jalankan**:

   ```powershell
   npm run dev
   ```

5. **Login** dengan salah satu akun lokal (lihat `.docs/LOCAL_TEST_ACCOUNTS.md`):

   | Role | Email |
   |---|---|
   | Admin | `adit@flexboxstudio.site` |
   | Member | `rainer@flexboxstudio.site`, `kiandra@flexboxstudio.site`, `fakhri@flexboxstudio.site`, `bima@flexboxstudio.site` |

   Password tersimpan lokal di `.data/flexmeet-seed.env` (gitignored).

### Build produksi (lokal)

```powershell
npm run build
npm start   # default port 3000
```

`next.config.ts` memakai `images.unoptimized = true`. Build tidak butuh database
hidup: `getDb()` lazy dan Better Auth memakai placeholder secret saat kompilasi.

### Docker

```powershell
docker build -t flexmeet .
docker run --rm -p 3000:3000 --env-file .env.local flexmeet
```

Image menyimpan `node_modules` agar migrasi/seed bisa dijalankan sebagai task
satu kali di container yang sama (`npm run db:migrate`).

---

## Environment Variables

Lihat `.env.example`. Ringkasan:

| Variable | Default | Fungsi |
|---|---|---|
| `NEXT_PUBLIC_USE_MOCK_API` | `true` | Hanya string `"false"` mengaktifkan backend nyata |
| `NEXT_PUBLIC_API_BASE_URL` | `/api` | Prefix endpoint API |
| `NEXT_PUBLIC_DEFAULT_TIMEZONE` | `Asia/Jakarta` | Zona tampilan default |
| `BETTER_AUTH_SECRET` | — | **Wajib.** Signing sesi + kunci HMAC/AES QR & token |
| `BETTER_AUTH_URL` | `http://localhost:3000` | URL Better Auth (cookie/origin) |
| `APP_URL` | `http://localhost:3000` | URL publik (tautan aktivasi) |
| `TRUSTED_ORIGINS` | — | Origin tambahan yang diizinkan (koma) |
| `DATABASE_URL` | — | Role runtime (`flexmeet_app`), DML-only |
| `MIGRATION_DATABASE_URL` | — | Role migrasi (`flexmeet_migrator`), DDL |
| `UPLOAD_DIR` | `.data/evidence` | Penyimpanan bukti privat (di luar `public/`) |
| `ALLOW_DEMO_LOGIN` | `false` | Endpoint `/api/auth/demo/*` (dev saja) |
| `ALLOW_EMAIL_ONLY_ACTIVATION` | `false` | Aktivasi tanpa token (dev saja, non-produksi) |
| `FLEXMEET_SEED_<NAMA>_PASSWORD` | — | Password 5 akun lokal untuk `db:seed:local` (jangan commit; dari `.data/flexmeet-seed.env`) |

**Jangan** set `ALLOW_DEMO_LOGIN` atau `ALLOW_EMAIL_ONLY_ACTIVATION` di produksi.
`BETTER_AUTH_SECRET` wajib di produksi (`src/lib/auth.ts` gagal cepat bila kosong).

---

## Script npm

| Script | Perintah | Fungsi |
|---|---|---|
| `dev` | `next dev` | Development server (port 3000) |
| `build` | `next build` | Build produksi |
| `start` | `next start` | Jalankan hasil build |
| `lint` | `eslint .` | Lint seluruh proyek |
| `typecheck` | `tsc --noEmit` | Cek tipe tanpa emit |
| `test` | `vitest run` | Unit + integration test |
| `test:e2e` | `playwright test` | E2E (menjalankan dev server otomatis, mock mode) |
| `db:generate` | `drizzle-kit generate` | Buat file migrasi dari schema |
| `db:migrate` | `drizzle-kit migrate` | Terapkan migrasi |
| `db:studio` | `drizzle-kit studio` | Drizzle Studio |
| `db:seed` | `tsx scripts/seed.ts` | Seed admin + member + settings |

---

## Testing

### Unit & integration (Vitest)

```powershell
npm test
```

Cakupan:

- `tests/unit/streak.test.ts` — present/late menambah streak, excused/pending/
  absent reset, cancelled & `countsForStreak=false` diabaikan.
- `tests/unit/recurrence.test.ts` — occurrence mingguan dibatasi `endDate`,
  bulanan clamp akhir bulan.
- `tests/unit/validation.test.ts` — login, aktivasi, token, alasan izin/koreksi.
- `tests/unit/server-crypto.test.ts` — HMAC/AES round-trip.
- `tests/unit/server-serialize.test.ts` / `server-utils.test.ts` — mapping DTO.
- `tests/unit/meeting-schedule.test.ts` — parsing `HH:mm`, batas 00:00/23:59,
  urutan jendela check-in, dan penolakan lintas tengah malam.
- `tests/integration/db.test.ts` — uji akses DB (butuh `DATABASE_URL`; di-skip
  bila env tidak ada).
- `tests/integration/meetings.test.ts` — jadwal valid/tidak valid, hapus hanya
  tanpa riwayat, batal menyimpan riwayat (PostgreSQL asli).

### E2E (Playwright)

```powershell
npx playwright install chromium   # sekali
npm run test:e2e
```

Playwright otomatis menjalankan dev server **dengan `NEXT_PUBLIC_USE_MOCK_API=true`**
(terlepas dari `.env.local`) agar asersi deterministik terhadap seed.

Skenario:

1. **Member journey** — login, validasi form, QR check-in, guard duplikat, state
   kamera ditolak/sesi tutup/akses terbatas, token kedaluwarsa, rekap, streak,
   izin, profil, ubah password.
2. **Admin journey** — login, buat seri berulang + pratinjau, kelola peserta,
   kontrol absensi (token/QR/tutup sesi), buka sesi, buat anggota, suspend/
   reactivate, koreksi kehadiran, log audit, setujui izin, laporan, pengaturan.
3. **Responsive audit** — cek horizontal overflow di 360/390/768/1024/1440/1920 px
   untuk 15 route (satu test per viewport agar Chromium tidak kehabisan memori).
4. **UX revisi pertemuan** (`tests/e2e/meeting-ux.spec.ts`) — dialog konfirmasi
   hapus/batal (detail objek, focus trap, Escape, focus kembali ke trigger),
   form kosong + error per field, 09:00/16:20/23:59, waktu tidak valid, selesai
   lebih awal, batas terlambat di luar jendela, pemilihan peserta, dan seri
   berulang.

E2E **real HTTP + PostgreSQL** terpisah (bukan mock), memakai `.env.local` mode
nyata dan kredensial dari env:

```powershell
Get-Content .data\flexmeet-seed.env | Where-Object { $_ -match '^FLEXMEET_SEED_' } | ForEach-Object { $k,$v = $_ -split '=',2; Set-Item -Path "Env:$k" -Value $v }
$env:FLEXMEET_ADMIN_EMAIL='adit@flexboxstudio.site'; $env:FLEXMEET_ADMIN_PASSWORD=$env:FLEXMEET_SEED_ADIT_PASSWORD
$env:FLEXMEET_MEMBER_EMAIL='rainer@flexboxstudio.site'; $env:FLEXMEET_MEMBER_PASSWORD=$env:FLEXMEET_SEED_RAINER_PASSWORD
npm run test:e2e:http
```

Laporan QA lengkap: `.docs/QA_REPORT.md`.

---

## Akun & Data Demo (mode mock)

Data dari `src/mocks/seed.ts`. **Password apa pun diterima** (mock tidak
memverifikasi); validasi form tetap minimal 6 karakter.

| Akun | Email | Status | Peran |
|---|---|---|---|
| Raka Wijaya | `raka@flexbox.id` | active | Admin |
| Nara Putri | `nara@example.com` | active | Member (persona utama) |
| Dimas Prakoso | `dimas@example.com` | invited | Member |
| Intan Sari | `intan@example.com` | suspended | Member |
| + 23 anggota lain | `*@example.com` | mixed | Member |

Data penting demo:

- Pertemuan aktif: `mtg-dec05` — **Sync Tim Mingguan**, 5 Des 2026, sesi `open`.
- QR seed: `FLEXBOX-QR-SYNC-DEC05-A9F3K2`.
- Token cadangan seed: `48271904`. Token state kedaluwarsa: `60271904`.
- Setelah Nara check-in, streak menjadi **5**.

Reset data demo (DevTools Console, lalu reload):

```js
localStorage.removeItem("flexmeet_frontend_mock_state_v1");
```

---

## Deployment

Deploy produksi: satu container Next.js + PostgreSQL 18 (Coolify), tanpa
Vercel/Supabase. Ringkas:

1. **Database** — buat PostgreSQL 18 di Coolify, lalu buat role
   `flexmeet_migrator` + `flexmeet_app` dan database `flexmeet_db` (SQL lengkap
   di `.docs/DEPLOYMENT.md`). PostgreSQL 18: mount volume di
   **`/var/lib/postgresql`** (bukan `/var/lib/postgresql/data`).
2. **Aplikasi** — source repo ini, build via `Dockerfile`, port `3000`, health
   check `/api/health`. Set env di [tabel di atas](#environment-variables).
3. **Volume** — mount persisten di `/app/.data/evidence` (bukti izin, wajib
   bertahan saat redeploy).
4. **Migrasi + seed** (satu kali, terminal container):

   ```bash
   npm run db:migrate
   npm run db:seed   # deploy pertama saja
   ```

Jangan pakai `drizzle-kit push` di produksi. Panduan penuh & troubleshooting:
`.docs/DEPLOYMENT.md`, `.docs/BACKUP_RESTORE.md`.

---

## Troubleshooting

| Masalah | Penyebab | Solusi |
|---|---|---|
| `npm install` gagal | Node terlalu lama / lockfile | Pakai Node 20 LTS, hapus `node_modules`, ulangi |
| Halaman kosong / redirect loop (mock) | State `localStorage` rusak | Hapus key `flexmeet_frontend_mock_state_v1`, reload |
| Data demo berubah terus (mock) | State mock tersimpan di browser | Reset key di atas atau pakai incognito |
| Build gagal ambil font | Tidak ada internet saat build | Sambungkan internet atau pakai font lokal |
| Login 401 setiap API call (backend) | Domain/origin cookie tidak cocok | Set `BETTER_AUTH_URL`/`APP_URL` + `TRUSTED_ORIGINS` ke domain asli |
| `/api/health` → `database: "down"` | Host/port salah, DB mati, atau firewall | Cek `DATABASE_URL`, status PostgreSQL |
| `no pg_hba.conf entry` | Rule role belum ada | Jalankan `scripts/setup-postgres.ps1` |
| Evidence 404 setelah redeploy | Volume tidak ter-mount | Mount `/app/.data/evidence` |
| Check-in selalu “Sudah check-in” | Record `present`/`late` sudah ada | Pakai akun lain / reset state |
| Token tidak cocok | Token sudah di-regenerate | Generate ulang dari Admin → Kontrol absensi |
| `npm run test:e2e` gagal | Chromium belum ada | `npx playwright install chromium` |
| Port 3000 terpakai | Proses lain | `npm run dev -- --port 3001` (sesuaikan Playwright) |

---

## Dokumentasi

### `.FlexMeet_planning/` — arahan produk & arsitektur

| File | Isi |
|---|---|
| `README.md` | Ringkasan paket perencanaan & keputusan produk |
| `PRD.md` | Ruang lingkup, business rules (BR-01…BR-23), acceptance criteria |
| `DATABASE_DESIGN.md` | Skema PostgreSQL logis, constraint, transaksi, storage, backup |
| `SYSTEM_ARCHITECTURE.md` | Arsitektur aplikasi, modul, QR/token, keamanan, topologi VPS/Coolify |
| `USER_FLOWS.md` | Alur Member/Admin dalam Mermaid |
| `DEPLOYMENT_GUIDE.md` | Checklist deploy VPS + Coolify, migrasi, backup, restore |

### `.docs/` — dokumentasi operasional & integrasi

| File | Isi |
|---|---|
| `FRONTEND_API_CONTRACTS.md` | Batas frontend, env, daftar endpoint, error code, keputusan UI |
| `POSTGRESQL_LOCAL_SETUP.md` | Setup Postgres lokal, peran least-privilege, verifikasi |
| `DEPLOYMENT.md` | Deploy Coolify, env, volume, migrasi |
| `BACKUP_RESTORE.md` | Backup/restore database + bukti izin |
| `SECURITY.md` | Kontrol keamanan & model ancaman |

> Dokumen perencanaan adalah **spesifikasi**, bukan kode yang sudah dieksekusi.
> Pin versi dependency, uji otorisasi, dan verifikasi restore DB + volume sebelum
> produksi.

---

## Lisensi

MIT © 2026 FlexBox. Lihat [`LICENSE`](./LICENSE).
