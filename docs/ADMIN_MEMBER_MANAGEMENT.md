# Panduan Manajemen Anggota Admin

> **FlexMeet** — untuk penggunaan pengembangan dan QA lokal saja. Tidak ada
> penyebaran ke VPS/Coolify, DNS, database produksi, email real, atau webhook
> produksi.

## 1. Overview

- **Backend**: Better Auth + Drizzle ORM + PostgreSQL. Semua mutasi diawasi
  server-side dari session cookie (`getActor` / `requireAdmin`).
- **Frontend**: Next.js App Router, React 19, TypeScript, Tailwind.
- **Anggota (member)**: hanya bisa membaca/profil sendiri, absen, izin,
  streak. Mutasi profil/dari password mandiri dinonaktifkan (Task 9).
- **Admin**: mengelola seluruh data member melalui `/api/admin/*`.

## 2. Menambah Member Baru

### Melalui Admin Dashboard

1. Buka `/admin/members/new` (butuh login admin).
2. Isi formulir: nama, email, kode anggota (opsional), mode penyediaan
   (`invite` langsung / `direct`).
3. Klik **Buat**. Member akan langsung aktif (mode `direct`) atau
   menerima token undangan (mode `invite`).

### API

- `POST /admin/members` — body: `{ name, email, memberCode?, provisionMode? }`
- Admin juga bisa `PATCH /admin/members/[id]` untuk update nama/email/kode/status.
- `POST /admin/members/[id]/password` — reset kata sandi member (tanpa kata
  sandi lama).

## 3. Mengelola Member (Nama / Email / Avatar / Status / Kode)

### Dashboard → Members → daftar → [id]

- **Nama & Email**: `PATCH /admin/members/[id]` dengan body `{ name, email }`.
- **Avatar**: `PUT /admin/members/[id]/avatar` dengan data URL base64.
  - Validasi MIME type (`image/*`) dan magic bytes (JPEG/PNG).
  - Gambar disimpan di storage lokal dan diekspos melalui
  `/api/members/[id]/avatar`.
- **Status Aktif/Suspended**: `PATCH /admin/members/[id]/status`
  dengan `{ status: "active" | "suspended" }`.
- **Kode Anggota**: `PATCH /admin/members/[id]` dengan `{ memberCode }`.

### API Relevant

| Endpoint | Method | Deskripsi |
|----------|--------|-----------|
| `/api/admin/members` | `POST` | Buang member baru |
| `/api/admin/members/[id]` | `PATCH` | Update nama/email/kode/status |
| `/api/admin/members/[id]/status` | `PATCH` | Set status aktif/suspended |
| `/api/admin/members/[id]/avatar` | `PUT` | Unggah avatar |
| `/api/admin/members/[id]/password` | `POST` | Reset kata sandi member |
| `/api/admin/members/[id]` | `GET` (via browser) | Halaman detail admin |

**Catatan**: Admin tidak boleh mereset password sendiri melalui API;
gunakan fitur `change password` internal Better Auth jika dibutuhkan.

## 4. Menghapus/ Mengaktifkan Member

- `PATCH /admin/members/[id]/status` → `{ status: "suspended" }` → akun
  diaktifkan, semua session dihapus.
- `PATCH /admin/members/[id]/status` → `{ status: "active" }` → akun
  diaktifkan kembali.

## 5. Pengelolaan Profil & Kata Sandi

- **Profil mandiri (self-service) dihapus** (Task 9). Rute lama
  `/profile` dan `/profile/password` dialihkan ke `/dashboard`.
- **Update profil** hanya melalui admin (`PATCH /admin/members/[id]`).
- **Reset kata sandi** hanya melalui admin (`POST /admin/members/[id]/password`).
- Anggota tidak bisa mengubah nama, email, atau password melalui UI sendiri.
- Better Auth session tetap aktif; admin bisa mengelola sesi melalui dashboard.

## 6. Alur Verifikasi & Aktivasi

- Pendaftaran baru (mode `invite`): anggota mendapat token satu pakai
  7 hari. Aktivasi melalui `/auth/activate?token=...`.
- Mode `direct`: admin langsung membuat member aktif, tidak perlu token.
