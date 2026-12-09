# FlexMeet — FlexBox Attendance

Aplikasi web absensi internal tim **FlexBox**. Menyediakan dua pengalaman berbasis peran:

- **Member** — check-in lewat QR / token cadangan, melihat rekap kehadiran, streak, mengajukan izin, dan mengelola profil.
- **Admin** — mengelola anggota, pertemuan sekali/bulanan, sesi absensi (QR + token), koreksi kehadiran, persetujuan izin, laporan, dan pengaturan.

> **Status repo:** ini adalah **frontend prototype/demo yang sudah berjalan penuh dengan mock service**. Backend nyata (Next.js API routes, Better Auth, Drizzle, PostgreSQL, upload evidence) **belum ada di repo ini**. Lihat [Status & Batasan](#status--batasan).

---

## Daftar Isi

1. [Ringkasan](#ringkasan)
2. [Status & Batasan](#status--batasan)
3. [Fitur](#fitur)
4. [Tech Stack](#tech-stack)
5. [Arsitektur](#arsitektur)
6. [Struktur Folder](#struktur-folder)
7. [Routing & Halaman](#routing--halaman)
8. [Alur Bisnis](#alur-bisnis)
9. [Model Data](#model-data)
10. [Akun Demo & Data Seed](#akun-demo--data-seed)
11. [Cara Menjalankan Proyek](#cara-menjalankan-proyek)
12. [Script npm](#script-npm)
13. [Testing](#testing)
14. [Mode Mock vs Integrasi Backend](#mode-mock-vs-integrasi-backend)
15. [Desain & Responsivitas](#desain--responsivitas)
16. [Troubleshooting](#troubleshooting)
17. [Dokumentasi Perencanaan](#dokumentasi-perencanaan)
18. [Lisensi](#lisensi)

---

## Ringkasan

FlexMeet adalah sistem manajemen kehadiran pertemuan internal. Fokus MVP:

- Satu sumber kebenaran untuk akun anggota, jadwal pertemuan, kehadiran, izin, dan streak.
- Check-in cepat memakai QR statis per sesi atau token cadangan 8 digit.
- Izin wajib beralasan dan wajib disetujui admin.
- Streak hanya menghitung kehadiran nyata (`present` / `late`).
- Koreksi manual kehadiran wajib beralasan dan tercatat di audit log.

Repo ini berisi implementasi UI lengkap untuk seluruh alur Member dan Admin, dengan lapisan data yang bisa diganti antara **mock** dan **HTTP**.

---

## Status & Batasan

### Sudah ada di repo

- Next.js App Router + React 19 + TypeScript strict.
- Seluruh halaman Member dan Admin (lihat [Routing](#routing--halaman)).
- `FlexMeetService` sebagai satu kontrak layanan + dua implementasi:
  - `MockFlexMeetService` (default, persistensi `localStorage`).
  - `HttpFlexMeetService` (scaffold untuk backend nyata).
- Seed data demo: 1 admin, 27 anggota, 10 pertemuan, sesi absensi, record kehadiran, izin, audit log, pengaturan.
- Logika domain murni: streak, recurrence, format WIB, validasi Zod.
- Unit test (Vitest) dan E2E test (Playwright), termasuk audit overflow responsif.
- Kontrak API backend terdokumentasi di `.docs/FRONTEND_API_CONTRACTS.md`.

### Belum ada di repo

| Bagian | Keterangan |
|---|---|
| API routes (`src/app/api/**`) | Belum dibuat. Endpoint hanya kontrak di dokumen. |
| Database & migrasi | Tidak ada Drizzle schema/migration. Rancangan ada di `.FlexMeet_planning/DATABASE_DESIGN.md`. |
| Autentikasi nyata | Tidak ada Better Auth. Mock tidak memverifikasi password. |
| Upload evidence | Hanya preview client-side (`evidencePreviewUrl`), belum ada penyimpanan privat. |
| Dockerfile & deployment | Belum ada Dockerfile; panduan Coolify masih rencana. |
| Scheduler finalisasi sesi | Belum ada job/cron. Penutupan sesi dilakukan manual dari UI. |
| Guard otorisasi route | Halaman admin/member bisa dibuka langsung; data fallback diambil dari seed. |

> **Jangan pakai mock mode untuk produksi.** Token, password, dan otorisasi di mock hanya simulasi. Semua aturan keamanan produksi ada di dokumen perencanaan.

---

## Fitur

### Member

- **Beranda** — sapaan, pertemuan aktif, status sesi, streak saat ini, persentase kehadiran, aksi cepat.
- **Scan QR** — aktivasi kamera (`getUserMedia`), tombol simulasi scan, tampilan error khusus: kamera ditolak, sudah check-in, sesi ditutup, akses terbatas.
- **Input Token** — input 8 digit, validasi inline, state token kedaluwarsa, redirect ke halaman sukses.
- **Rekap Absensi** — riwayat pertemuan, status, waktu, dan metode check-in.
- **Streak** — current streak, longest streak, dan riwayat pertemuan terakhir.
- **Izin & Riwayat** — daftar pengajuan, detail, form pengajuan baru (alasan wajib, deskripsi opsional, bukti foto opsional), pembatalan.
- **Profil** — edit nama/email, ubah kata sandi, logout.
- **Check-in sukses** — status, waktu, metode, dan streak baru.

### Admin

- **Dashboard** — KPI anggota, kehadiran hari ini, pertemuan mendatang, izin menunggu.
- **Pertemuan** — daftar pertemuan, buat pertemuan sekali, buat seri berulang dengan pratinjau occurrence, kelola peserta.
- **Kontrol Absensi** — buka/tutup sesi, QR asli yang bisa dipindai, regenerate QR, generate/sembunyikan token cadangan, statistik check-in, modal konfirmasi tutup sesi + hasil akhir.
- **Anggota** — daftar/filter anggota, buat akun (status `invited`), detail anggota, tangguhkan/aktifkan kembali.
- **Rekap Kehadiran** — tabel record per pertemuan, koreksi status dengan alasan wajib, log audit koreksi.
- **Pengajuan Izin** — antrean izin, detail alasan + bukti, setujui/tolak dengan catatan.
- **Laporan** — ringkasan kehadiran, tren per rentang, laporan per anggota.
- **Pengaturan** — zona waktu, default jendela check-in, batas terlambat, panjang token.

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
| Unit test | Vitest `^3.1.3` |
| E2E test | Playwright `^1.52.0` |
| Lint | ESLint 9 + `eslint-config-next` |

---

## Arsitektur

```mermaid
flowchart TD
    P[app/**/page.tsx] --> C[FlexMeetContext]
    C --> F[flexMeetService facade]
    F -->|NEXT_PUBLIC_USE_MOCK_API != false| M[MockFlexMeetService]
    F -->|NEXT_PUBLIC_USE_MOCK_API = false| H[HttpFlexMeetService]
    M --> L[(localStorage)]
    H --> A[/api/* backend/]
    C --> D[lib: streak, recurrence, format, validation]
    M --> D
    P --> U[components/ui + layout]
```

- **Satu kontrak layanan** di `src/lib/api/contracts.ts` (`FlexMeetService` + semua DTO). UI tidak tahu apakah data berasal dari mock atau HTTP.
- **Facade** di `src/lib/api/service.ts` memilih implementasi saat module dimuat.
- **Mock** menyimpan seluruh snapshot state ke `localStorage` dan memakai seed saat pertama kali dibuka.
- **Context** (`src/context/FlexMeetContext.tsx`) memegang snapshot, sesi aktif, toast, dan membungkus semua aksi layanan dengan `refresh()`.
- **Logika domain** tidak bergantung pada React:
  - `src/lib/streak.ts` — perhitungan streak.
  - `src/lib/recurrence.ts` — pembuatan occurrence mingguan/bulanan.
  - `src/lib/format.ts` — format tanggal/waktu WIB deterministik.
  - `src/lib/validation.ts` — schema Zod.

---

## Struktur Folder

```text
flexmeet/
├── public/images/                  # Logo FlexBox (wordmark + mark)
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Root layout + FlexMeetProvider + font Inter
│   │   ├── page.tsx                # Redirect berbasis sesi & role
│   │   ├── globals.css             # Tailwind + design token FlexBox
│   │   ├── (auth)/                 # login, activate
│   │   ├── (member)/               # dashboard, scan, token, attendance, streak,
│   │   │                           # permissions, profile, checkin/success
│   │   └── (admin)/admin/          # dashboard, meetings, attendance, members,
│   │                               # records, permissions, reports, settings
│   ├── components/
│   │   ├── layout/                 # AdminShell, MemberShell
│   │   └── ui/                     # Button, Card, Modal, QrCodeBox, StatusBadge, dll.
│   ├── context/FlexMeetContext.tsx # State global + aksi + toast
│   ├── lib/
│   │   ├── api/                    # contracts, service facade, HTTP client
│   │   ├── format.ts               # Formatter tanggal/waktu/label (WIB)
│   │   ├── recurrence.ts           # Generator jadwal berulang
│   │   ├── streak.ts               # Kalkulasi streak
│   │   ├── types.ts                # Tipe domain
│   │   └── validation.ts           # Schema Zod
│   └── mocks/
│       ├── mockService.ts          # Implementasi mock + localStorage
│       └── seed.ts                 # Data demo lengkap
├── tests/
│   ├── unit/                       # streak, recurrence, validation
│   └── e2e/flexmeet.spec.ts        # Journey Member, Admin, responsive audit
├── .docs/                          # Dokumentasi integrasi frontend-backend
├── .FlexMeet_planning/             # PRD, arsitektur, DB, user flow, deployment
├── .env.example
├── next.config.ts                  # images.unoptimized = true
├── playwright.config.ts
├── vitest.config.ts
└── package.json
```

---

## Routing & Halaman

### Publik / Auth

| Route | Fungsi |
|---|---|
| `/` | Redirect: belum login → `/login`, admin → `/admin/dashboard`, member → `/dashboard` |
| `/login` | Form login + tombol demo admin |
| `/activate` | Aktivasi akun yang dibuat admin (`?email=&token=`) |

### Member

| Route | Fungsi |
|---|---|
| `/dashboard` | Beranda member |
| `/scan` | Scan QR kamera / simulasi |
| `/token` | Input token 8 digit |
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

## Alur Bisnis

### 1. Autentikasi & aktivasi

- Admin membuat akun anggota → status `invited`.
- Anggota membuka tautan aktivasi, membuat password → status `active`.
- Login menolak akun `suspended` dan `invited`.
- Logout menghapus sesi.

> Di mock: password **tidak diverifikasi**. Email yang tidak dikenal akan jatuh ke akun admin jika mengandung `admin` atau `raka@flexbox.id`, selain itu ke `usr-nara`.

### 2. Pertemuan

- Pertemuan sekali disimpan sebagai satu `Meeting`.
- Seri berulang menghasilkan occurrence individual (default maksimum **8 occurrence** per pembuatan).
- Setiap occurrence punya peserta, sesi absensi, QR, dan token sendiri.
- Recurrence mendukung `weekly` dan `monthly`; tanggal akhir bulan di-clamp dengan aman (31 Jan → 28/29 Feb).

### 3. Sesi absensi

1. Admin membuka sesi → status sesi `open`, pertemuan `ongoing`.
2. QR statis dibuat; token cadangan 8 digit tersedia.
3. Admin dapat regenerate QR atau menampilkan/menyembunyikan token.
4. Admin menutup sesi → QR & token dicabut, pertemuan `completed`, status akhir peserta ditetapkan:
   - sudah check-in → tetap `present` / `late`
   - izin `approved` → `excused`
   - izin `pending` → `pending_review`
   - tanpa check-in/izin → `absent`

### 4. Check-in QR / token

Validasi mock:

1. Akun tidak `suspended`.
2. Sesi ada dan `open`.
3. Pertemuan ada.
4. User ada di `participantIds`.
5. Token cocok (untuk metode token).
6. Belum ada record `present`/`late` untuk pertemuan itu.
7. Izin `pending` milik user otomatis di-`withdrawn` jika check-in berhasil.
8. QR → `present`; token → `late` (simulasi demo).
9. Streak dihitung ulang dan dikembalikan.

Kode error yang dipetakan ke UI: `SESSION_CLOSED`, `ALREADY_CHECKED_IN`, `NOT_PARTICIPANT`, `SUSPENDED`, `TOKEN_EXPIRED`, `TOKEN_INVALID`.

### 5. Izin

- Alasan wajib (minimal 4 karakter), deskripsi maksimal 500 karakter.
- Tidak boleh mengajukan izin jika sudah check-in pada pertemuan tersebut.
- Admin menyetujui → record kehadiran menjadi `excused`.
- Admin menolak setelah sesi ditutup → record menjadi `absent` jika ada.
- Keputusan menyimpan reviewer, waktu, catatan, dan audit log.

### 6. Streak

Definisi: jumlah **pertemuan yang dihitung** dan benar-benar dihadiri secara berurutan.

| Status kehadiran | Hitung streak? | Efek |
|---|---|---|
| `present` | Ya | +1 |
| `late` | Ya | +1 |
| `excused` | Tidak | Reset ke 0 |
| `pending_review` | Tidak | Reset ke 0 |
| `absent` | Tidak | Reset ke 0 |

Aturan tambahan:

- Pertemuan `cancelled` diabaikan.
- Pertemuan `countsForStreak = false` diabaikan.
- Hanya pertemuan yang user-nya ada di `participantIds` yang dihitung.
- Pertemuan tanpa record final diabaikan (belum terjadi/belum final).
- Check-in sukses langsung menaikkan streak.

### 7. Koreksi & audit

- Koreksi status wajib menyertakan alasan (minimal 5 karakter).
- Setiap koreksi membuat entri `AuditLog` (`attendance.corrected`) berisi status lama/baru, aktor, dan alasan.
- Aksi admin lain yang diaudit: pembuatan/suspend/reactivate anggota, approve/reject izin, buka/tutup sesi, regenerate QR, generate token.

---

## Model Data

Tipe domain ada di `src/lib/types.ts`; snapshot layanan di `src/lib/api/contracts.ts`.

| Entitas | Ringkasan |
|---|---|
| `UserAccount` | `id`, `name`, `email`, `role` (`admin`/`member`), `memberCode`, `accountStatus` (`invited`/`active`/`suspended`), `initials` |
| `MeetingSeries` | Template seri: recurrence rule, default time, durasi, default jendela check-in, `countsForStreak`, status |
| `Meeting` | Occurrence: `startsAt`, `endsAt`, `checkinOpensAt`, `checkinClosesAt`, `lateAfter`, `participantIds`, status |
| `AttendanceSession` | Satu sesi per pertemuan: status (`not_open`/`open`/`closed`), QR value, expiry, backup token + visibility |
| `AttendanceRecord` | Satu record per user per pertemuan: status, metode, waktu, admin note |
| `LeaveRequest` | Izin: alasan, deskripsi, bukti, status workflow (`pending`/`approved`/`rejected`/`withdrawn`), reviewer |
| `MemberStreak` | `currentStreak`, `longestStreak`, 4 pertemuan terakhir (dihitung, bukan disimpan di state) |
| `AuditLog` | Aktor, aksi, entitas, status lama/baru, alasan, waktu |
| `SystemSettings` | Zona waktu, default jendela check-in, batas terlambat, panjang token |
| `FlexMeetStateSnapshot` | Seluruh state: session, users, series, meetings, sessions, records, leave requests, audit logs, settings |

Catatan penting:

- Status **izin** (`pending` dll.) terpisah dari status **kehadiran** (`excused` dll.).
- `MemberStreak` **tidak** ada di snapshot; selalu dihitung dari meetings + records.
- `resetDemoData()` tersedia di service, tetapi belum diekspos ke UI.

---

## Akun Demo & Data Seed

Semua data berasal dari `src/mocks/seed.ts`.

| Akun | Email | Status | Peran |
|---|---|---|---|
| Raka Wijaya | `raka@flexbox.id` | active | Admin |
| Nara Putri | `nara@example.com` | active | Member (persona utama) |
| Bayu Pratama | `bayu@example.com` | active | Member |
| Ayu Lestari | `ayu@example.com` | active | Member |
| Dimas Prakoso | `dimas@example.com` | invited | Member |
| Intan Sari | `intan@example.com` | suspended | Member |
| Wulan Maharani | `wulan@example.com` | invited | Member |
| 21 anggota lain | `*@example.com` | active | Member |

Catatan login mock:

- **Password apa pun diterima** selama lolos validasi form (minimal 6 karakter).
- Tombol **“Lihat demo admin”** langsung masuk sebagai Raka Wijaya.
- Akun `invited` dan `suspended` tetap ditolak dengan pesan yang sesuai.

Data penting untuk demo:

- Pertemuan aktif: `mtg-dec05` — **Sync Tim Mingguan**, 5 Des 2026, sesi `open`.
- QR seed: `FLEXBOX-QR-SYNC-DEC05-A9F3K2`.
- Token cadangan seed: **`48271904`**.
- Token untuk menguji state kedaluwarsa: **`60271904`**.
- Nara belum check-in pada `mtg-dec05`, jadi alur QR/token bisa dicoba langsung.
- Setelah check-in, streak Nara menjadi **5**.
- Pertemuan berikutnya: `mtg-dec12`, `mtg-dec19`.
- Riwayat: 14, 18, 21, 25, 28, 30 Nov dan 2 Des 2026.

Reset data demo:

```js
// DevTools Console, lalu reload
localStorage.removeItem("flexmeet_frontend_mock_state_v1");
```

---

## Cara Menjalankan Proyek

### Prasyarat

- **Node.js 20 LTS** atau lebih baru (Next.js 15 minimal Node 18.18; Node 20 LTS disarankan).
- npm (sudah termasuk Node.js).
- Koneksi internet saat `npm install` dan saat build/dev pertama (font Inter diambil via `next/font/google`).
- Opsional: browser Chromium untuk E2E via Playwright.

### Langkah (Windows PowerShell)

```powershell
# 1. Masuk ke folder proyek
cd "D:\Kiandra Gagah\Projek Gabut\flexmeet"

# 2. Install dependency
npm install

# 3. Buat file environment lokal
Copy-Item .env.example .env.local

# 4. Jalankan development server
npm run dev
```

Buka **http://localhost:3000**.

### Langkah (bash / macOS / Linux / Git Bash)

```bash
cd flexmeet
npm install
cp .env.example .env.local
npm run dev
```

### Login pertama

1. Buka `http://localhost:3000` → otomatis diarahkan ke `/login`.
2. Pilih salah satu:
   - Klik **“Lihat demo admin”** untuk masuk sebagai admin, atau
   - Isi email `nara@example.com` + password bebas (minimal 6 karakter), lalu **Masuk**.
3. Alternatif: buka langsung `/login`, lalu `/activate?email=dimas@example.com` untuk mencoba aktivasi akun `invited`.

### Build produksi

```bash
npm run build
npm start
```

`next.config.ts` memakai `images.unoptimized = true`, jadi tidak perlu konfigurasi image loader tambahan.

---

## Script npm

| Script | Perintah | Fungsi |
|---|---|---|
| `dev` | `next dev` | Development server (default port 3000) |
| `build` | `next build` | Build produksi |
| `start` | `next start` | Menjalankan hasil build |
| `lint` | `eslint .` | Lint seluruh proyek |
| `typecheck` | `tsc --noEmit` | Cek tipe tanpa emit |
| `test` | `vitest run` | Unit test |
| `test:e2e` | `playwright test` | E2E test (menjalankan dev server otomatis) |

---

## Testing

### Unit test (Vitest)

```bash
npm test
```

Cakupan:

- `tests/unit/streak.test.ts` — present/late menambah streak, excused/pending/absent mereset, cancelled & `countsForStreak=false` diabaikan.
- `tests/unit/recurrence.test.ts` — occurrence mingguan dibatasi `endDate`, bulanan clamp akhir bulan.
- `tests/unit/validation.test.ts` — login, aktivasi, token 8 digit, alasan izin/koreksi.

### E2E test (Playwright)

Pertama kali:

```bash
npx playwright install chromium
```

Lalu:

```bash
npm run test:e2e
```

Playwright otomatis:

- Menjalankan `npm run dev -- --hostname 127.0.0.1 --port 3000`.
- Memakai `baseURL` `http://127.0.0.1:3000`.
- Mengulang server yang sudah berjalan (`reuseExistingServer: true`).

Skenario:

1. **Member journey** — login, validasi form, QR check-in, guard duplikat, state kamera ditolak/sesi tutup/akses terbatas, token kedaluwarsa, rekap, streak, izin, profil, ubah password.
2. **Admin journey** — demo login, buat seri berulang + pratinjau, kelola peserta, kontrol absensi, buka sesi, buat token, regenerate QR, tutup sesi, buat anggota, suspend/reactivate, koreksi kehadiran, log audit, setujui izin, laporan, pengaturan.
3. **Responsive audit** — cek horizontal overflow di 360/390/768/1024/1440/1920 px untuk 17 route.

> Test mengandalkan seed data. Jika state `localStorage` sudah berubah, hasil bisa berbeda. Jalankan di browser/konteks baru atau reset state mock.

---

## Mode Mock vs Integrasi Backend

### Environment variables

Salin `.env.example` → `.env.local`.

| Variable | Default | Fungsi |
|---|---|---|
| `NEXT_PUBLIC_USE_MOCK_API` | `true` | `"false"` → pakai HTTP. Nilai lain/absen → mock |
| `NEXT_PUBLIC_API_BASE_URL` | `/api` | Prefix endpoint backend |
| `NEXT_PUBLIC_DEFAULT_TIMEZONE` | `Asia/Jakarta` | **Dokumentasi saja; belum dibaca kode** |

Catatan: `useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false"` — jadi hanya string `"false"` yang mematikan mock.

### Mock mode (default)

- Implementasi: `src/mocks/mockService.ts`.
- State dipersist di `localStorage` dengan key `flexmeet_frontend_mock_state_v1`.
- Seed dibuat saat pertama kali dibuka.
- Tidak ada network request.

### HTTP mode

Set `NEXT_PUBLIC_USE_MOCK_API=false`, lalu backend harus menyediakan endpoint yang dipanggil `HttpFlexMeetService` (`src/lib/api/service.ts`):

```
GET    /api/bootstrap
POST   /api/auth/sign-in/email
POST   /api/auth/demo/admin          (endpoint demo)
POST   /api/auth/demo/member         (endpoint demo)
POST   /api/auth/activate
POST   /api/auth/sign-out
PATCH  /api/member/profile
POST   /api/auth/change-password
POST   /api/attendance/check-in/qr
POST   /api/attendance/check-in/token
POST   /api/permissions
POST   /api/permissions/:id/withdraw
POST   /api/admin/members
PATCH  /api/admin/members/:id
PATCH  /api/admin/members/:id/status
POST   /api/admin/meetings
POST   /api/admin/meeting-series
PUT    /api/admin/meetings/:id/participants
POST   /api/admin/meetings/:id/session/open
POST   /api/admin/meetings/:id/session/close
POST   /api/admin/meetings/:id/session/qr/regenerate
POST   /api/admin/meetings/:id/session/token
POST   /api/admin/meetings/:id/session/token/visibility
POST   /api/admin/attendance/:recordId/correct
POST   /api/admin/permissions/:id/review
PUT    /api/admin/settings
```

Kontrak detail, payload, error code, dan catatan keamanan ada di **`.docs/FRONTEND_API_CONTRACTS.md`**.

Backend target menurut dokumen perencanaan:

- Next.js server services + **Better Auth** (`emailAndPassword.disableSignUp = true`).
- **Drizzle ORM** + PostgreSQL di VPS via Coolify.
- Upload evidence ke volume privat (`UPLOAD_DIR`), bukan `public/`, disajikan lewat route terautentikasi.
- QR/token disimpan sebagai hash, bukan plaintext.
- Secret server-only (jangan pakai prefix `NEXT_PUBLIC_`).

---

## Desain & Responsivitas

- Design token FlexBox di `src/app/globals.css`: navy `#183a71`, blue `#2052a0`, background `#f3f6fc`, ink `#162644`.
- Font Inter via `next/font/google`.
- **Member** mobile-first, container `max-w-[460px]`, bottom navigation 4 tab.
- **Admin** sidebar desktop/tablet; di bawah `768px` menjadi drawer. Tabel dibungkus scroll horizontal.
- Fokus keyboard terlihat (`:focus-visible`), label ARIA pada navigasi dan tombol ikon.
- QR digambar sebagai SVG asli memakai `qrcode`, sehingga bisa dipindai.
- Format waktu deterministik WIB (UTC+7) agar render server dan client konsisten.

---

## Troubleshooting

| Masalah | Penyebab | Solusi |
|---|---|---|
| `npm install` gagal | Node terlalu lama / lockfile | Pakai Node 20 LTS, hapus `node_modules`, ulangi |
| Halaman kosong / redirect loop | `localStorage` state rusak | Hapus key `flexmeet_frontend_mock_state_v1`, reload |
| Data demo berubah terus | State mock tersimpan di browser | Reset key di atas, atau pakai incognito |
| Build gagal mengambil font | Tidak ada internet saat build | Sambungkan internet atau ganti font lokal |
| `npm run test:e2e` gagal | Browser Playwright belum ada | `npx playwright install chromium` |
| Port 3000 dipakai | Proses lain | `npm run dev -- --port 3001` dan sesuaikan `playwright.config.ts` |
| Langsung bisa buka `/admin/*` | Belum ada route guard | Normal untuk prototype; tambahkan guard saat backend/auth siap |
| Check-in selalu “Sudah check-in” | Record `present`/`late` sudah ada di state | Reset localStorage atau pakai akun lain |
| Token tidak cocok | Token seed `48271904` sudah berubah | Generate ulang dari Admin → Kontrol absensi |

---

## Dokumentasi Perencanaan

Dua folder dokumen punya peran berbeda:

### `.FlexMeet_planning/` — arahan produk & arsitektur

| File | Isi |
|---|---|
| `README.md` | Ringkasan paket perencanaan & keputusan produk |
| `PRD.md` | Ruang lingkup, business rules (BR-01…BR-23), acceptance criteria |
| `DATABASE_DESIGN.md` | Skema PostgreSQL logis, constraint, transaksi, storage, backup |
| `SYSTEM_ARCHITECTURE.md` | Arsitektur aplikasi, modul, QR/token, keamanan, topologi VPS/Coolify |
| `USER_FLOWS.md` | Alur Member/Admin dalam Mermaid |
| `DEPLOYMENT_GUIDE.md` | Checklist deploy VPS + Coolify, migrasi, backup, restore |

### `.docs/` — dokumentasi integrasi frontend

| File | Isi |
|---|---|
| `FRONTEND_API_CONTRACTS.md` | Batas frontend, env, daftar endpoint, error code, keputusan UI |
| `.Readme.md` | Catatan singkat tujuan folder |

Dokumen perencanaan adalah **spesifikasi**, bukan kode yang sudah dieksekusi. Pin versi dependency, generate schema Better Auth, tulis migrasi Drizzle, dan uji otorisasi sebelum produksi.

---

## Backend (Next.js + PostgreSQL)

Backend asli sudah tersedia di repo ini (Better Auth + Drizzle ORM + PostgreSQL 18).
Frontend tetap utuh; mock mode masih default. Untuk memakai backend asli set
`NEXT_PUBLIC_USE_MOCK_API=false` dan isi variabel di `.env.local` (lihat `.env.example`).

```bash
# 1. Siapkan PostgreSQL lokal (sekali, PowerShell sebagai Administrator)
.\scripts\setup-postgres.ps1 -AppPassword '<app-pw>' -MigratorPassword '<migrator-pw>'

# 2. Terapkan migrasi + seed admin & anggota demo
npm run db:migrate
npm run db:seed

# 3. Jalankan
npm run dev
```

Panduan lengkap:

| Dokumen | Isi |
|---|---|
| `.docs/POSTGRESQL_LOCAL_SETUP.md` | Setup lokal, peran least-privilege, verifikasi |
| `.docs/DEPLOYMENT.md` | Deploy Coolify, env, volume, migrasi |
| `.docs/BACKUP_RESTORE.md` | Backup/restore database + bukti izin |
| `.docs/SECURITY.md` | Kontrol keamanan & model ancaman |

Akun seed default: `admin@flexbox.local` / `FlexMeetAdmin123!` dan
`nara@flexbox.local` / `FlexMeetMember123!` — ganti setelah login pertama.

---

## Lisensi

MIT © 2026 FlexBox. Lihat `LICENSE`.
