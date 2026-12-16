# Rekap Kehadiran FlexMeet

Dokumen ini menjelaskan satu sumber kebenaran rekap kehadiran setelah perbaikan pada branch `fix/flexmeet-branding-delete-attendance`.

## 1. Definisi pertemuan yang dihitung

Sebuah pertemuan masuk denominator rekap hanya bila seluruh syarat berikut terpenuhi:

- `status === "completed"` (sudah difinalisasi; `scheduled`/`ongoing` tidak dihitung),
- tidak dibatalkan,
- `isRequired !== false` (pertemuan opsional tidak dihitung),
- `startsAt <= sekarang`,
- peserta adalah anggota yang lolos filter laporan, dan
- tanggal WIB pertemuan berada dalam rentang `start`/`end` bila filter tanggal diisi.

Pertemuan yang belum selesai tidak pernah dianggap "tidak hadir".

## 2. Rumus persentase

```
attendanceRate = (present + late) / (present + late + absent) * 100
```

- `excused` (izin disetujui) tidak dihitung sebagai absen dan dikeluarkan dari denominator.
- `pending_review` (tinjauan tertunda) juga dikeluarkan dari denominator.
- Pembulatan dua desimal (`Math.round(x * 10000) / 100`).
- Denominator nol menghasilkan `0`, bukan `NaN`.

## 3. Record yang belum ada

Record absensi yang belum dibuat/difinalisasi **bukan** `pending_review`. Record yang hilang dihitung sebagai `openMeetings` (kolom "Belum difinalisasi") dan tidak memengaruhi pembilang maupun penyebut.

Bug lama: loop per anggota memakai `else pending += 1`, sehingga setiap record yang tidak ada masuk ke `pendingReview`. Akibatnya kolom "Tinjauan" membengkak dan `openMeetings` selalu nol. Perbaikan memisahkan keduanya:

- `pendingReview` hanya menghitung record berstatus `pending_review`,
- `openMeetings = required - (present + late + excused + absent + pendingReview)`.

## 4. Zona waktu

Filter tanggal memakai kalender `Asia/Jakarta`, bukan potongan string UTC. Fungsi `wibDate(iso)` memformat instan dengan `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" })` menjadi `YYYY-MM-DD`. Pertemuan pukul 01:00 WIB tanggal 6 Desember (18:00 UTC tanggal 5) masuk filter tanggal 6, bukan 5.

## 5. Satu sumber kebenaran

- `src/lib/attendance-report.ts` — fungsi murni `buildAttendanceReport(input, filters, now)`; dipakai klien dan server.
- `src/server/attendance-report.ts` — memuat data dari PostgreSQL lalu memanggil fungsi murni.
- `src/app/api/admin/reports/attendance/route.ts` — API tabel (mode `members`/`meetings`, paginasi).
- `src/app/api/admin/reports/attendance/export/route.ts` — ekspor Excel (Ringkasan Anggota, Detail Kehadiran, Statistik Pertemuan) dari laporan yang sama.
- `src/app/(admin)/admin/records/page.tsx` — UI memakai fungsi murni yang sama sehingga tabel, kartu ringkasan, dan ekspor tidak dapat menyimpang.

Filter yang didukung: `start`, `end`, `memberId`, `meetingId`, `status`, `accountStatus`, `q` (nama/kode). Filter status diterapkan pada baris anggota dan detail pertemuan sekaligus agar ringkasan dan ekspor konsisten.

## 6. Perilaku UI `/admin/records`

- Tab "Per anggota": kolom Nama, Kode, Wajib, Hadir, Terlambat, Izin, Tidak hadir, Tinjauan, Persentase.
- Tab "Per pertemuan": detail per anggota/pertemuan dengan status final, catatan koreksi, dan tautan "Koreksi →".
- Deep-link `?meetingId=` dihormati (dipakai dari halaman kontrol absensi dan presentasi).
- Tautan "Log koreksi" membawa `meetingId` aktif bila ada.
- Record tanpa status final ditampilkan "Belum difinalisasi", bukan status karangan.

## 7. Verifikasi

- `tests/unit/attendance-report.test.ts`: kualifikasi pertemuan, record hilang bukan `pending_review`, exclusion `excused`/`pending_review`, rumus present+late, filter WIB, filter meeting/status.
- `tests/integration/meetings.test.ts`: hapus permanen ditolak 409 saat sesi terbuka; hapus tanpa riwayat berhasil; pembatalan mencabut QR.
- `tests/e2e/branding-delete-attendance.spec.ts`: filter `?meetingId=`, kolom rekap, dan tampilan detail.
- `npm test`: 222/222 lolos. `npm run test:e2e`: 31/31 lolos. `npm run build` dan `npm run typecheck` lolos.

## 8. Belum diverifikasi

- Ekspor Excel end-to-end lewat sesi admin nyata (`test:e2e:http`) belum dijalankan di lingkungan ini.
- Perilaku crawler Open Graph eksternal tidak diuji; tag metadata diverifikasi di DOM.