# Laporan Perbaikan Bug

Tanggal: 16 Desember 2026.

## Attendance

- Open session validation kini menegakkan jendela check-in server-side, batas keterlambatan, expiry QR, dan penolakan lintas tengah malam.
- Issue QR dan backup token tetap hour atomic transaction.
- Presentation/read mode membedakan pertemuan yang dibatalkan dan yang sudah selesai.
- Error check-in kini dibedakan: belum dibuka, sudah ditutup, tidak cocok, kedaluwarsa, bukan peserta, dan sudah check-in.

## Time picker 24 jam

- Menambahkan komponen reusable `TimePicker24` dan menerapkannya pada form pertemuan dan membuka absensi.
- Preview linimasa/jendela check-in sebelum sesi dibuka.

## Leave management

- Migrasi backward-compatible: `request_type`, `start_date`, `end_date`, `meeting_id` nullable, constraint tinggal bentuk.
- Submit membedakan meeting vs period dengan validasi tanggal, peserta, overlap, check-in/kehadiran valid, dan evidence.
- Review: approval meeting dan periode berjalan transactionally, tidak menimpa `present`/`late`, tidak menduplikasi excused, dan mencatat audit.
- Admin center menampilkan periode dan foto; member history mempertahankan leave tanpa meeting. Popup sukses hanya muncul setelah API berhasil; gagal mempertahankan nilai form.

## Tests

206 test Vitest lolos, termasuk integrasi PostgreSQL nyata. E2E mock perlu dibuat clean .next sebelum jalan full suite.

## Branding, hapus pertemuan, dan rekap kehadiran (branch `fix/flexmeet-branding-delete-attendance`)

### 1. Branding FlexBox

- **Gejala:** tab memakai judul generik, tidak ada favicon/apple touch icon resmi, dan metadata Open Graph kosong sehingga pratinjau tautan tidak memakai identitas FlexBox.
- **Akar masalah:** `src/app/layout.tsx` hanya mengekspor `title`/`description`; aset `public/images/flexbox-logo-mark.png` dan `flexbox-wordmark.png` belum dirujuk sebagai ikon/metadata.
- **Perbaikan:** metadata brand dipusatkan di `src/lib/brand.ts` (`brandMetadata`) lalu dipakai `layout.tsx`. Ikon memakai mark, Open Graph memakai wordmark. Header, sidebar admin/member, login, dan aktivasi tetap memakai `BrandLogo` (dua aset resmi yang sama).
- **Sebelum → sesudah:** tanpa favicon/OG → favicon + apple touch icon + `og:title`/`og:image` FlexBox; judul tab tetap "FlexBox Attendance — Absensi Internal FlexBox".

### 2. Hapus / batalkan pertemuan

- **Gejala:** penghapusan permanen dapat mencoba berjalan pada pertemuan yang masih punya sesi terbuka atau riwayat kehadiran, dan UI tidak memberi jalan ke kontrol sesi saat server menolak.
- **Akar masalah:** aturan hapus belum ditegakkan konsisten di server/UI; pesan konflik sesi terbuka tidak seragam; tidak ada navigasi lanjutan saat 409.
- **Perbaikan:** `DELETE /api/admin/meetings/[id]` hanya mengizinkan hard delete bila tidak ada sesi `open` dan tidak ada `attendance_records`; jika tidak, balas `409` dengan kode `SESSION_OPEN` / `ATTENDANCE_RECORDS_EXIST`. `PATCH` membatalkan pertemuan, menutup sesi, dan mencabut seluruh QR/token aktif. UI `admin/meetings` membedakan Hapus (tanpa riwayat) vs Batalkan (ada riwayat), memblokir klik ganda, mempertahankan dialog saat gagal, memetakan error lewat `apiErrorMessage`, dan menampilkan dialog "Sesi absensi masih dibuka" dengan tombol "Buka kontrol absensi" saat menerima 409 sesi terbuka. Pesan server dan mock diseragamkan menjadi "Tutup sesi absensi terlebih dahulu sebelum menghapus pertemuan."

### 3. Rekap kehadiran

- **Gejala:** anggota tanpa record pada pertemuan yang sudah selesai terhitung sebagai `pending_review` sehingga kolom "Tinjauan" membengkak; filter tanggal UI memakai potongan string UTC, bukan kalender WIB; UI `/admin/records` dan ekspor menghitung sendiri sehingga bisa berbeda dari API laporan.
- **Akar masalah:** loop per anggota memakai `else pending += 1` untuk record yang tidak ada; logika rekap terduplikasi di server, halaman, dan ekspor.
- **Perbaikan:** seluruh aturan pindah ke `src/lib/attendance-report.ts` (murni, dipakai server, ekspor, dan halaman). Record yang tidak ada dihitung `openMeetings` (belum difinalisasi), bukan `pendingReview`; `excused` dan `pending_review` dikeluarkan dari denominator; filter tanggal memakai kalender `Asia/Jakarta` (`wibDate`). `/admin/records` kini memakai fungsi yang sama, menghormati `?meetingId=`, menampilkan tab per anggota/per pertemuan, dan menyediakan tautan "Log koreksi" serta "Koreksi →".

### 4. Perubahan database

- Tidak ada migrasi baru. Skema yang ada sudah memuat `meetings.is_required`, `member_profiles.archived_*`, dan FK `attendance_records.meeting_id`/`attendance_codes.session_id`/`meeting_participants.meeting_id` dengan `ON DELETE CASCADE`. Tidak ada perubahan destruktif; auth, RBAC, validasi, dan audit log dipertahankan.

### 5. File utama yang berubah

- `src/lib/brand.ts` (baru), `src/app/layout.tsx`
- `src/lib/attendance-report.ts` (baru), `src/server/attendance-report.ts`
- `src/app/api/admin/reports/attendance/route.ts`, `.../export/route.ts`
- `src/app/api/admin/meetings/[id]/route.ts`
- `src/app/(admin)/admin/meetings/page.tsx`, `src/app/(admin)/admin/records/page.tsx`
- `src/mocks/mockService.ts`
- Tes: `tests/unit/attendance-report.test.ts`, `tests/unit/brand-metadata.test.ts`, `tests/integration/meetings.test.ts`, `tests/e2e/branding-delete-attendance.spec.ts`, `tests/e2e/flexmeet.spec.ts`, `tests/e2e/functional-qa.spec.ts`

### 6. Hasil verifikasi

- `npm run typecheck`: lolos.
- `npm run lint`: 0 error (3 warning lama `no-unused-vars` di route anggota, tidak terkait perubahan ini).
- `npm test`: 222/222 lolos (31 file, termasuk integrasi PostgreSQL nyata).
- `npm run build`: lolos.
- `npm run test:e2e`: 31/31 lolos (Chromium, mock), termasuk 3 skenario baru branding/hapus sesi terbuka/rekap.

### 7. Belum diverifikasi

- `npm run test:e2e:http` (Better Auth + PostgreSQL penuh) belum dijalankan di lingkungan ini.
- Pratinjau Open Graph oleh crawler eksternal (WhatsApp/Slack) belum diuji langsung; yang diverifikasi adalah tag `og:*` dan aset di halaman.
- Unduhan Excel tidak diuji end-to-end di mode mock (endpoint export memerlukan sesi admin nyata); format workbook diverifikasi lewat unit test `xlsx`.
