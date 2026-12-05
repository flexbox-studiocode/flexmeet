# FlexMeet — Frontend Integration Readiness & Backend API Contracts

Dokumen ini mendokumentasikan seluruh integration points, environment variables, kontrak API, dan pemetaan antara frontend FlexMeet dan backend developer (Next.js Server Services + Better Auth + Drizzle ORM + PostgreSQL).

## 1. Strict Frontend Boundary & Mode Konfigurasi

Frontend dibangun agar siap disambungkan ke backend tanpa perubahan arsitektur pada komponen UI:

- **Interface Tunggal:** [`src/lib/api/contracts.ts`](../src/lib/api/contracts.ts) mendefinisikan `FlexMeetService` dan seluruh DTO request/response.
- **Facade Service:** [`src/lib/api/service.ts`](../src/lib/api/service.ts) membaca `NEXT_PUBLIC_USE_MOCK_API`:
  - `NEXT_PUBLIC_USE_MOCK_API=true` (default development): mendelegasikan ke [`src/mocks/mockService.ts`](../src/mocks/mockService.ts) dengan persistensi `localStorage` terisolasi.
  - `NEXT_PUBLIC_USE_MOCK_API=false` (production / backend integration): mendelegasikan langsung ke `HttpFlexMeetService` melalui [`src/lib/api/client.ts`](../src/lib/api/client.ts) (`credentials: "include"` untuk cookie HttpOnly Better Auth).

### Environment Variables Frontend (`.env.example`)

| Variable | Contoh Nilai | Fungsi |
|---|---|---|
| `NEXT_PUBLIC_USE_MOCK_API` | `true` / `false` | Mengaktifkan mock service saat backend belum tersedia; matikan saat integrasi produksi |
| `NEXT_PUBLIC_API_BASE_URL` | `/api` | Prefix endpoint API backend |
| `NEXT_PUBLIC_DEFAULT_TIMEZONE` | `Asia/Jakarta` | Zona waktu tampilan default (WIB) |

## 2. Daftar Endpoint Backend yang Dibutuhkan

### 2.1 Authentication & Profile (Better Auth + `member_profiles`)

| Method | Endpoint | Konsumen Frontend | Catatan Kontrak |
|---|---|---|---|
| `GET` | `/api/bootstrap` | `FlexMeetContext` | Mengembalikan sesi aktif + snapshot data sesuai role (`member` hanya menerima data miliknya) |
| `POST` | `/api/auth/sign-in/email` | `/login` | `{ email, password }` → `AuthSession`. Harus menolak akun `suspended` / `invited` |
| `POST` | `/api/auth/activate` | `/activate` | `{ email, password, token }` → aktivasi satu kali, set password, buat sesi |
| `POST` | `/api/auth/sign-out` | `/profile`, `AdminShell` | Revoke Better Auth session & hapus cookie |
| `PATCH` | `/api/member/profile` | `/profile` | `{ name, email }` → update profil sendiri (role tidak boleh diubah dari klien) |
| `POST` | `/api/auth/change-password` | `/profile/password` | `{ currentPassword, newPassword }` → validasi & update hash kata sandi |

> **Catatan BR-01:** Public self-registration dinonaktifkan (`emailAndPassword.disableSignUp = true`). Frontend tidak menyediakan halaman pendaftaran publik.

### 2.2 Member Check-in & Permissions

| Method | Endpoint | Konsumen Frontend | Catatan Kontrak |
|---|---|---|---|
| `POST` | `/api/attendance/check-in/qr` | `/scan` | `{ qrCredential, meetingId? }` → `CheckinResult`. Server menentukan `present`/`late` berdasarkan waktu server & `late_after`, validasi roster, tolak duplikasi (`ALREADY_CHECKED_IN`), tolak sesi tutup (`SESSION_CLOSED`), tolak non-peserta (`NOT_PARTICIPANT`) |
| `POST` | `/api/attendance/check-in/token` | `/token` | `{ token, meetingId? }` → `CheckinResult`. Memanggil layanan check-in yang sama dengan QR, menerapkan rate limit & error `TOKEN_EXPIRED` / `TOKEN_INVALID` |
| `POST` | `/api/permissions` | `/permissions/new` | `multipart/form-data` atau JSON `{ meetingId, reason, description, evidence }`. Foto disimpan di persistent volume privat (`UPLOAD_DIR`), bukan `public/` |
| `POST` | `/api/permissions/:id/withdraw` | `/permissions/[id]` | Membatalkan pengajuan `pending` milik anggota sendiri |
| `GET` | `/api/files/evidence/:requestId` | `/permissions/[id]`, `/admin/permissions/[id]` | Authenticated stream file bukti foto (hanya pemilik atau admin) |

### 2.3 Admin Operations

| Method | Endpoint | Konsumen Frontend | Catatan Kontrak |
|---|---|---|---|
| `POST` | `/api/admin/members` | `/admin/members/new` | `{ name, email, memberCode? }` → buat Better Auth user + `member_profiles` + kirim email aktivasi satu kali |
| `PATCH` | `/api/admin/members/:id` | `/admin/members/[id]` | `{ name, email, memberCode? }` → update profil anggota |
| `PATCH` | `/api/admin/members/:id/status` | `/admin/members/[id]` | `{ status: "active" \| "suspended" }` → revoke seluruh sesi saat `suspended` + tulis `audit_logs` |
| `POST` | `/api/admin/meetings` | `/admin/meetings/new` | Membuat pertemuan satu kali + snapshot `meeting_participants` + `attendance_sessions` |
| `POST` | `/api/admin/meeting-series` | `/admin/meetings/new` (Pratinjau seri) | Membuat `meeting_series` + individual occurrences `meetings` + roster per occurrence |
| `PUT` | `/api/admin/meetings/:id/participants` | `/admin/meetings/[id]/participants` | `{ participantIds: string[] }` → update roster sebelum pertemuan dimulai |
| `POST` | `/api/admin/meetings/:id/session/open` | `/admin/attendance/open` | `{ checkinOpensAt, checkinClosesAt, lateAfter, qrExpiresAt }` → buat high-entropy QR secret (simpan hash di DB, kembalikan plaintext ke admin) |
| `POST` | `/api/admin/meetings/:id/session/close` | `/admin/attendance` | Tutup sesi idempotent, revoke QR/token, finalisasi `absent`/`excused`/`pending_review`, hitung ulang streak |
| `POST` | `/api/admin/meetings/:id/session/qr/regenerate` | `/admin/attendance` | Revoke QR lama, terbitkan QR baru |
| `POST` | `/api/admin/meetings/:id/session/token` | `/admin/attendance` | Generate 8-digit backup token (simpan hash di DB, kembalikan sekali ke admin) |
| `POST` | `/api/admin/attendance/:recordId/correct` | `/admin/records/[recordId]/correct` | `{ status, reason }` → wajib alasan (BR-18), simpan `audit_logs`, hitung ulang `member_streaks` |
| `POST` | `/api/admin/permissions/:id/review` | `/admin/permissions/[id]` | `{ decision: "approved" \| "rejected", reviewNote? }` → update status izin, attendance outcome, audit log, streak |
| `PUT` | `/api/admin/settings` | `/admin/settings` | `{ timezone, checkinLeadMinutes, checkinCloseMinutes, lateAfterMinutes, backupTokenLength }` |

## 3. Kode Error Standar Check-in yang Diharapkan Frontend

Frontend memetakan kode error berikut secara langsung ke tampilan UI sesuai Figma:

- `SESSION_CLOSED` → `/scan?state=closed` ("Absensi ditutup")
- `ALREADY_CHECKED_IN` → `/scan?state=already-checked-in` ("Sudah check-in")
- `NOT_PARTICIPANT` / `SUSPENDED` → `/scan?state=restricted` ("Akses check-in terbatas")
- `TOKEN_EXPIRED` → state "Token kedaluwarsa" pada `/token`
- `TOKEN_INVALID` → pesan validasi inline pada form `/token`

## 4. Keputusan UI & Arsitektur Tambahan

1. **Konsistensi Persona Anggota:** Pada beberapa frame Figma, Beranda menampilkan inisial `NP` dan sapaan `Halo, Gatot!` sementara halaman Profil menampilkan `Nara Putri` (`NP`, `FB-024`, `nara@example.com`). Frontend menampilkan sapaan secara dinamis mengikuti nama depan pengguna yang sedang masuk (`Halo, Nara!`) agar konsisten dengan data profil & sesi.
2. **Responsivitas Member di Desktop:** Desain Figma Member dibuat untuk mobile (`390×844`). Pada layar tablet/desktop (`≥768px`), `MemberShell` memusatkan container mobile-first (`max-w-[460px]`) dengan bingkai halus agar tidak terjadi peregangan berlebih maupun perubahan bahasa visual.
3. **Responsivitas Admin di Mobile:** Desain Figma Admin tersedia untuk Desktop (`1360px`) dan Tablet (`1024px`). Pada viewport mobile (`<768px`), sidebar beralih menjadi slide-over drawer yang dibuka melalui tombol menu di topbar, dan seluruh tabel dibungkus kontainer scroll horizontal agar tidak terjadi page overflow.
4. **QR Code Asli:** Komponen [`QrCodeBox`](../src/components/ui/QrCodeBox.tsx) menghasilkan matriks QR SVG yang valid dan dapat dipindai menggunakan paket `qrcode` dengan warna dark navy FlexBox (`#162644`).
