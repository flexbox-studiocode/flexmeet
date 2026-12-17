# FlexMeet · Tinjauan alur absensi

## Temuan dari penggunaan awal

Versi awal berasal dari `origin/main` pada `e99a6d5`. Pengujian awal menggunakan Chromium, admin 1440 × 960 dan anggota 390 × 844, lalu mengganti ukuran layar untuk memeriksa kontrol admin.

- Di ponsel, empat kartu metrik mendahului sesi aktif dan tabel jadwal terpotong. Dashboard baru memisahkan sesi aktif dari agenda. Admin dapat membuka proyektor langsung dan meninjau izin dari daftar nama.
- Form menampilkan contoh waktu tetap di atas linimasa yang berubah. Ringkasan di ponsel muncul setelah tombol simpan. Sekarang linimasa memakai input pengguna dan ringkasan mendahului penyimpanan.
- Tautan daftar hadir mengarah ke rekap yang hanya memuat pertemuan wajib yang sudah selesai. Kontrol kini menampilkan peserta, waktu masuk, pencarian, dan filter yang mengecualikan izin disetujui. Tautan rekap muncul saat pertemuan memenuhi aturan rekap.
- Layar proyektor mengulang status dan enam kartu statistik. QR sekarang punya ruang khusus dengan batas putih empat modul, angka agregat dan waktu kedaluwarsa.
- Di pemindai, navigasi bawah menimpa opsi token pada viewport awal. Kedua alternatif sekarang berdampingan dan pilihan meeting ikut dibawa saat berpindah metode. Anggota bisa membuka bukti kembali dari riwayat.
- Di rekap ponsel, status dan koreksi ada di sebelah kanan area yang tampak. Baris baru menyusun ulang informasi di bawah nama. Tampilan per anggota dan ringkasan membawa label angka ke setiap baris.

## Dasar desain

| Referensi | Interaksi yang dipelajari | Keputusan untuk FlexMeet |
| --- | --- | --- |
| [Luma · Host Events on the Go](https://help.luma.com/p/luma-ios-app) | Host memindai tiket dan bisa mencari tamu dari daftar. Tab Home menampilkan acara terdekat. | Anggota FlexBox yang memindai kode. Beranda mengutamakan sesi yang bisa diikuti. Foto dan token berada dekat tombol kamera. Admin dapat mencari nama atau kode anggota tanpa meninggalkan QR. |
| [Slido · Present mode](https://community.slido.com/presenter-best-practices-214/use-slido-with-a-qr-code-529?fid=82&tid=529) | Peserta dapat melihat QR dan cara bergabung saat presentasi berlangsung. | Tampilkan QR besar di bidang putih, waktu berlaku, dan angka agregat. Nama peserta tetap di layar kontrol. Token mengikuti pengaturan visibilitas sesi. |
| [Linear · Filters](https://linear.app/docs/filters) | Daftar hasil berubah saat filter dipilih. Kriteria aktif bisa diperiksa kembali. | Pencarian dan pilihan pertemuan tetap terlihat. Tanggal dan status dapat dilipat. Jumlah dan rincian filter aktif tetap terbaca, dengan satu tindakan untuk menghapus semuanya. |

Referensi di atas berasal dari panduan produk publik. Alur FlexMeet diuji langsung di browser. Logo FlexBox tetap dipakai. Biru kobalt menandai tindakan utama, hijau menandai sesi terbuka atau kehadiran dan kuning menandai keterlambatan atau hal yang perlu ditinjau. Setiap status disertai teks. DM Sans dimuat lokal dengan angka tabular. Efek transparan dibatasi pada navigasi dan latar dialog.

## Perbandingan visual

Data uji bawaan mencakup 24 peserta pada sesi aktif, 18 check-in, dua izin disetujui dan empat peserta lain. Jam perangkat dan tanggal tetap pada data demo dapat berbeda. Gambar QR hanya memuat kode demo. Sebagian gambar sepanjang halaman memperlihatkan bilah navigasi tetap pada posisi viewport awal.

| Layar | Sebelum | Sesudah |
| --- | --- | --- |
| Masuk | ![Masuk sebelum](before-login.png) | ![Masuk sesudah](after-login.png) |
| Dashboard admin | ![Dashboard admin sebelum](before-admin.png) | ![Dashboard admin sesudah](after-admin.png) |
| Dashboard admin di ponsel | ![Dashboard admin di ponsel sebelum](before-admin-phone.png) | ![Dashboard admin di ponsel sesudah](after-admin-phone.png) |
| Form dengan judul panjang | ![Form dengan judul panjang sebelum](before-new.png) | ![Form dengan judul panjang sesudah](after-new.png) |
| Jadwal dan aksi | ![Jadwal dan aksi sebelum](before-meetings.png) | ![Jadwal dan aksi sesudah](after-meetings.png) |
| Kontrol dan pemantauan | ![Kontrol dan pemantauan sebelum](before-control.png) | ![Kontrol dan pemantauan sesudah](after-control.png) |
| Kontrol di ponsel | ![Kontrol di ponsel sebelum](before-control-phone.png) | ![Kontrol di ponsel sesudah](after-control-phone.png) |
| Presentasi QR | ![Presentasi QR sebelum](before-present.png) | ![Presentasi QR sesudah](after-present.png) |
| Beranda anggota | ![Beranda anggota sebelum](before-member.png) | ![Beranda anggota sesudah](after-member.png) |
| Pemindai | ![Pemindai sebelum](before-scan.png) | ![Pemindai sesudah](after-scan.png) |
| Bukti kehadiran | ![Bukti kehadiran sebelum](before-receipt.png) | ![Bukti kehadiran sesudah](after-receipt.png) |
| Riwayat anggota | ![Riwayat anggota sebelum](before-history.png) | ![Riwayat anggota sesudah](after-history.png) |
| Rekap admin | ![Rekap admin sebelum](before-records.png) | ![Rekap admin sesudah](after-records.png) |
| Rekap di ponsel | ![Rekap di ponsel sebelum](before-records-phone.png) | ![Rekap di ponsel sesudah](after-records-phone.png) |

Contoh tambahan di ponsel mencakup [form dengan 24 peserta](after-new-phone.png) dan [jadwal dengan judul panjang](after-meetings-phone.png).

## Hasil QA lokal

| Pengujian | Hasil |
| --- | --- |
| ESLint, TypeScript, build Next.js | Lulus dalam pemeriksaan akhir. Build berhasil dengan API simulasi dan API HTTP. Next.js masih memperingatkan bahwa `metadataBase` memakai localhost untuk metadata pratinjau tautan. |
| Vitest | 247/247 lulus dalam 33 berkas, termasuk tes integrasi PostgreSQL 18 lokal. |
| Playwright Chromium, API simulasi | 35/35 lulus. Meliputi pembacaan QR lewat kamera virtual, penghentian stream, filter tanpa hasil, kegagalan ekspor, keyboard, dan pemulihan fokus. |
| Playwright Chromium, HTTP dan PostgreSQL lokal terisolasi | 15/18 lulus pada putaran pertama. Tiga tes tertahan batas login. Ketiganya lulus saat diulang setelah jeda tanpa mengubah batas login. Termasuk skenario dua akun dan simulasi respons 503 saat dashboard dimuat, lalu pemulihan lewat “Coba lagi”. |
| Pemeriksaan tambahan di Chromium | 16 halaman × 8 lebar layar (320, 360, 390, 768, 1024, 1280, 1440, 1920 px). Tidak ditemukan lagi kontrol, judul, tabel atau QR yang keluar dari viewport secara horizontal dalam 128 kombinasi. Izin kamera ditolak, foto rusak, layar penuh dan pergantian halaman daftar juga diuji. |

Pengujian menemukan fokus yang hilang setelah menu dan pemilih jam ditutup, serta luapan pada kontrol absensi, presentasi, anggota dan izin. Perbaikan sudah diuji ulang.

Alur dua akun memakai admin 1440 × 900 dan anggota 360 × 800 di dua konteks browser. Tes membaca gambar QR dari tampilan presentasi melalui input foto anggota. Halaman bukti dimuat ulang dan dibuka kembali dari riwayat. Daftar admin diperbarui otomatis. Sesudah penutupan, tes memeriksa nama, status dan metode QR di rekap pertemuan yang sama serta keberhasilan unduhan Excel.

Belum diuji dengan kamera ponsel dan proyektor fisik, Safari, Firefox, pembaca layar atau server produksi. Pada alur dua akun, isi sel Excel tidak diperiksa satu per satu.

## Langkah verifikasi reviewer

1. Gunakan dua profil browser dan basis data uji. Masuk sebagai admin di desktop. Buat pertemuan wajib dengan judul panjang, waktu check-in yang mencakup waktu sekarang, dan anggota uji sebagai peserta.
2. Buka absensi dan pilih “Tampilkan QR besar”. Simpan gambar QR. Kembali ke kontrol admin dan aktifkan “Belum check-in”.
3. Di profil anggota berukuran ponsel, pilih pertemuan yang sama dan “Scan QR”. Unggah gambar tadi atau gunakan kamera. Periksa nama, status, waktu dan metode. Buka kembali bukti dari riwayat.
4. Pastikan peserta hilang dari filter “Belum check-in” dan muncul sebagai hadir atau terlambat di daftar lengkap. Tutup absensi dan buka “Lihat rekap”. Cocokkan data lalu unduh Excel.
5. Pada lebar 320 px, coba Tab dan Escape pada menu dan pemilih jam. Gunakan panah pada tab rekap. Cari nama yang tidak ada, hapus filter, dan periksa akses ke koreksi.

## Menjalankan ulang pengujian

Gunakan `npm ci` dan Chromium Playwright. Jalankan `npm run lint`, `npm run typecheck`, `npm run build` serta `npm test` dengan basis data uji terisolasi. Jalankan `npm run test:e2e -- --workers=2` untuk mode simulasi.

Untuk mengulang alur dua akun, gunakan PostgreSQL lokal terpisah yang sudah dimigrasi dan diisi melalui `npm run db:seed`. Aktifkan `NEXT_PUBLIC_USE_MOCK_API=false`, isi `FLEXMEET_ADMIN_EMAIL`, `FLEXMEET_ADMIN_PASSWORD`, `FLEXMEET_MEMBER_EMAIL`, dan `FLEXMEET_MEMBER_PASSWORD` untuk admin dan Nara Putri. Aktifkan `FLEXMEET_SESSION_QA=true` hanya untuk data uji karena tes membuat dan menutup satu pertemuan. Jalankan `npm run test:e2e:http -- session-ui.spec.ts` antara 00.05 dan sebelum 23.40 WIB agar jadwal berada di hari yang sama.

Pengujian HTTP untuk PR ini memakai build produksi lokal di port 3200 dengan konfigurasi Playwright sementara yang menonaktifkan peluncuran server dev. Perintah bawaan repositori di atas menjalankan server dev.
