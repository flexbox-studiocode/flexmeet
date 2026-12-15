# FlexMeet — Complete Navigation & Route Audit Matrix

## Summary Statistics

| Metric | Value |
|---|---:|
| Total App Router page routes (`src/app/**/page.tsx`) | 33 |
| Navigation paths verified | 42 |
| Unexpected 404 errors on valid routes | 0 |
| Broken internal links / `href="#"` placeholders | 0 |
| Legitimate 404 responses on nonexistent routes verified (`/rute-tidak-ada`, `/admin/rute-tidak-ada`) | 2 (HTTP 404) |
| Navigation Verification Coverage | **100%** of discovered application routes |

## Navigation Verification Matrix

| Source Page | Interactive Element / Direct Access | Required Role | Expected Destination | Actual Destination & HTTP/UI State | Status |
|---|---|---|---|---|---|
| Direct URL | `/` (Unauthenticated) | Guest | `/login` | Redirects cleanly to `/login` (`Masuk ke akun`) | Passed |
| Direct URL | `/admin` (Unauthenticated) | Guest | `/login?next=%2Fadmin%2Fdashboard` | HTTP `307` in middleware -> `/login?next=%2Fadmin%2Fdashboard`; normalized in mock client | Passed |
| Direct URL | `/admin/permissions` (Unauthenticated) | Guest | `/login?next=%2Fadmin%2Fpermissions` | HTTP `307` in middleware -> `/login?next=%2Fadmin%2Fpermissions` | Passed |
| Direct URL | `/admin` (Authenticated Admin) | Admin | `/admin/dashboard` | Redirects cleanly to `/admin/dashboard` (`Dashboard admin`) | Passed |
| Direct URL | `/dashboard` (Authenticated Admin) | Admin | `/admin/dashboard` | `MemberShell` redirects admin to `/admin/dashboard` | Passed |
| Direct URL | `/login` (Authenticated User) | Member / Admin | Role home (`/dashboard` or `/admin/dashboard`) or `?next=` | Redirects automatically to authorized home | Passed |
| Direct URL | `/admin` & `/admin/permissions` (Member) | Member | `"Akses ditolak"` card (no admin leak) | Renders `"Akses ditolak"` + `"Kembali ke beranda"` -> `/dashboard` | Passed |
| `/login` | Submit (`Masuk`) with `?next=%2Fadmin%2Fpermissions` | Admin | `/admin/permissions` | Navigates directly to `/admin/permissions` (`Pengajuan izin`) | Passed |
| `/activate` | Submit (`Aktifkan akun`) | Invited User | `/dashboard` | Activates user & navigates to `/dashboard` | Passed |
| `/profile` & `/profile/password` | Legacy URL visit | Member | `/dashboard` | Server redirect to `/dashboard` per Task 9 policy | Passed |
| Admin Sidebar / Drawer | `Ringkasan` / Brand Logo | Admin | `/admin/dashboard` | `/admin/dashboard` (`Dashboard admin`) | Passed |
| Admin Sidebar / Drawer | `Pertemuan` | Admin | `/admin/meetings` | `/admin/meetings` (`Pertemuan`) | Passed |
| Admin Sidebar / Drawer | `Kontrol absensi` | Admin | `/admin/attendance` | `/admin/attendance` (`Kontrol absensi`) | Passed |
| Admin Sidebar / Drawer | `Anggota` | Admin | `/admin/members` | `/admin/members` (`Anggota`) | Passed |
| Admin Sidebar / Drawer | `Rekap kehadiran` | Admin | `/admin/records` | `/admin/records` (`Rekap kehadiran`) | Passed |
| Admin Sidebar / Drawer | `Pengajuan izin` | Admin | `/admin/permissions` | `/admin/permissions` (`Pengajuan izin`) | Passed |
| Admin Sidebar / Drawer | `Laporan` | Admin | `/admin/reports` | `/admin/reports` (`Laporan kehadiran`) | Passed |
| Admin Sidebar / Drawer | `Pengaturan` | Admin | `/admin/settings` | `/admin/settings` (`Pengaturan`) | Passed |
| `/admin/dashboard` | `Buat pertemuan` | Admin | `/admin/meetings/new` | `/admin/meetings/new` (`Buat pertemuan`) | Passed |
| `/admin/dashboard` | KPI Card: `Anggota aktif` | Admin | `/admin/members` | `/admin/members` (`Anggota`) | Passed |
| `/admin/dashboard` | KPI Card: `Check-in hari ini` | Admin | `/admin/attendance` | `/admin/attendance` (`Kontrol absensi`) | Passed |
| `/admin/dashboard` | KPI Card: `Izin menunggu` | Admin | `/admin/permissions` | `/admin/permissions` (`Pengajuan izin`) | Passed |
| `/admin/dashboard` | KPI Card: `Kehadiran bulan ini` | Admin | `/admin/reports` | `/admin/reports` (`Laporan kehadiran`) | Passed |
| `/admin/dashboard` | Active Banner `Buka kontrol absensi` / Table `Kelola →` | Admin | `/admin/attendance?meetingId=...` | Opens meeting control for target meeting | Passed |
| `/admin/meetings` | `Daftar peserta` / `Detail →` | Admin | `/admin/meetings/[id]/participants` | `/admin/meetings/[id]/participants` (`Daftar peserta`) | Passed |
| `/admin/meetings` | `Atur absensi` / `/admin/attendance` `Buka absensi` | Admin | `/admin/attendance/open?meetingId=...` | `/admin/attendance/open` (`Buka absensi`) | Passed |
| `/admin/members` | `Buat akun anggota` / `Kelola →` | Admin | `/admin/members/new`, `/admin/members/[id]` | Renders create / member detail screens | Passed |
| `/admin/members/new` | `Buka tautan aktivasi` (Invite confirmation) | Admin/Guest | `/activate?email=...` | `/activate?email=...` pre-filled | Passed |
| `/admin/records` | `Log koreksi` / `Koreksi →` | Admin | `/admin/records/logs`, `/admin/records/[recordId]/correct` | Renders logs / correction form | Passed |
| `/admin/permissions` | `Tinjau →` / `Detail →` | Admin | `/admin/permissions/[id]` | `/admin/permissions/[id]` (`Tinjau pengajuan izin`) | Passed |
| `/admin/reports` | `Per anggota` | Admin | `/admin/reports/members` | `/admin/reports/members` (`Laporan per anggota`) | Passed |
| Member Sidebar / Bottom Nav | `Beranda`, `Scan QR`, `Input token`, `Rekap absensi`, `Streak`, `Izin` | Member | Corresponding `/dashboard`, `/scan`, `/token`, `/attendance`, `/streak`, `/permissions` | All 6 routes render expected headings & content | Passed |
| `/dashboard` | Quick `Ajukan izin` | Member | `/permissions/new` | `/permissions/new` (`Buat pengajuan`) | Passed |
| `/permissions` | Item card / `Lihat detail keputusan` | Member | `/permissions/[id]` | `/permissions/[id]` (status heading & details) | Passed |
| Dynamic invalid IDs | `/admin/records/tidak-ada-999/correct`, `/admin/meetings/tidak-ada-999/participants`, `/admin/permissions/tidak-ada-999`, `/admin/members/tidak-ada-999`, `/permissions/tidak-ada-999`, `/permissions/submitted?id=tidak-ada-999` | Admin / Member | Record-not-found recovery card + back link | Fixed (`DEF-003`): shows not-found message + return link, zero fallback leakage | Passed |
| Browser History | Back / Forward across `/admin/dashboard` ↔ `/admin/settings` | Admin | Consistent URLs & content | Restores `/admin/settings` and `/admin/dashboard` without loops | Passed |
| Nonexistent Routes | `/rute-tidak-ada`, `/admin/rute-tidak-ada` | Any | HTTP 404 | Returns HTTP 404 | Passed |
