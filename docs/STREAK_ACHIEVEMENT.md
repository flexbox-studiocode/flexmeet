# Kartu Pencapaian Streak FlexBox

> **FlexMeet** — untuk penggunaan pengembangan dan QA lokal saja. Tidak ada
> penyebaran ke VPS/Coolify, DNS, database produksi, email real, atau webhook
> produksi.

## 1. Desain Visual

Tiga ukuran kartu didukung (semua landscape/potrait/square, vektor SVG):

| Ukuran | Dimensi Pixels | Deskripsi |
|--------|----------------|-----------|
| Portrait | 1080 × 1350 | Vertikal, cocok untuk ponsel. |
| Landscape | 1920 × 1080 | Horizontal, cocok untuk desktop. |
| Square | 1080 × 1080 | Kotak, fleksibel. |

Warna brand:
- Navy: `#162644` (deep: `#0d1b33`)
- Blue: `#2052a0` (dark: `#183a71`, light: `#bedaff`, sky-soft: `#deebff`)
- Flame/Orange: `#ff8a3d` (deep: `#ff5d3b`)
- Muted: `#4a5d7a` (light: `#9db4d6`)

Elemen visual:
- Dua logo resmi FlexBox (mark + wordmark) di pojok atas kiri.
- Desirumen elips transparan di kiri atas & kanan bawah.
- Nilai streak di tengah (angka besar, warna sky).
- Bar ronde di bawah menampilkan streak terpanjang.

## 2. Konten Data

- **Nama member**: dari `member.name` (aktual dari Better Auth).
- **Current Streak**: `memberStreak.currentStreak` (angka nyata, 0 jika belum ada).
- **Longest Streak**: `memberStreak.longestStreak` (rekam semua waktu).
- **Recent meetings**: tidak ditampilkan ke teks (hanya visual di latiur).

Data sensitif (token, password, QR) **tidak** pernah muncul di teks kartu.

## 3. Ekspor

Format yang didukung: PNG, JPG, WebP, SVG, PDF.

- **Scene model**: layout logika di `src/lib/card/streak-card.ts`, di-render ke
  canvas (untuk raster) atau SVG vektor (`sceneToSvg`).
- **PDF**: struktur hand-roll dengan DCTDecode image embed; halaman ID-1
  (242.65 × 153.01 pt) meskipun ukuran kartu berbeda; aspek ratio di-
  komensionalkan ke canvas terlebih dahulu.
- **Web Share API**: digunakan jika tersedia (`navigator.share`), dengan
  fallback download.
- **Download fallback**: jika share gagal, file langsung didownload.

## 4. Penggunaan

- Dibuka dari halaman streak member: `Member → Streak → Bagikan kartu pencapaian`.
- Dialog memilih ukuran (portrait/landscape/square) dan format ekspor.
- Tombol share membuka native share sheet atau turun ke download.

## 5. Catatan Teknis

- **Dimensi fisik**: nilai pixels hanya skala visual; aspek ratio dipertahankan
  melalui CSS `aspect-ratio` dan rendering canvas.
- **CORS**: gambar logo di-load dengan `crossOrigin="anonymous"`.
- **Data sensitif**: kartu tidak mengandung token attendance, QR, atau password.
  Hanya name, email, streak count, longest streak yang tampil.
