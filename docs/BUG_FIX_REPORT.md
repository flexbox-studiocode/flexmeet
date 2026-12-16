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
