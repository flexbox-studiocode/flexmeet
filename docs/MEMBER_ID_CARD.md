# Kartu Identitas Member FlexBox

> **FlexMeet** — untuk penggunaan pengembangan dan QA lokal saja. Tidak ada
> penyebaran ke VPS/Coolify, DNS, database produksi, email real, atau webhook
> produksi.

## 1. Desain Visual

- **Ukuran fisik**: ID-1 landscape, 85,60 × 53,98 mm (ISO/IEC 7810).
- **Skala tampilan**: 10 px per mm → pratinjau layar 856 × 540 px.
- **Warna brand**:
  - Navy: `#183a71` (deep: `#0d1b33`)
  - Blue: `#2052a0` (dark: `#1e4a9e`, light: `#bedaff`, sky-soft: `#deebff`)
  - Muted: `#4a5d7a` (light: `#9db4d6`)
- **Font**: Sans-serif prop, teks terputih di atas latien gradient navy→blue.

## 2. Sisi Depan (Front)

- Logo FlexBox kiri atas.
- Avatar anggota (foto atau inisial jika tidak ada) di kanan atas.
- Nama anggota bawah kiri → besar.
- Kode anggota & status di bawah nama.
- Tepi bawah: strip dekoratif putih transparan.

## 3. Sisi Belakang (Back)

- Email sentral di tengah.
- Status anggota di bawah email.
- Tanggal terbit di kanan bawah.
- Member code di kanan bawah (atas status).
- Tulisan "FLEXBOX MEMBER CARD" di kiri atas.
- Strip latien dekoratif.

## 4. Ekspor

Format yang didukung: PNG, JPG, WebP, SVG, PDF.

- **Canvas rendering**: menggunakan scene model bersama (`memberIdentityScene`)
  ke canvas 2D, lalu `toBlob` per format.
- **PDF**: struktur PDF hand-rolled dengan DCTDecode image embed.
  `PDF_PAGE_ID1 = { width: 242.65, height: 153.01 }` pt (ID-1 landscape).
- **SVG**: renderer vektor benar dari scene (`sceneToSvg`), tidak memuat
  skrip atau resource eksternal.
- **Object URL**: dibersihkan setelah download (`URL.revokeObjectURL`).

## 5. Penggunaan di Admin

- Dibuka dari halaman detail member: `Anggota → [id] → Kartu Identitas`.
- Dialog menampilkan sisi depan & belakang, dengan kontrol unduh per format.
- Tombol print mengubah window ke mode cetak CSS.

## 6. Catatan Teknis

- **CORS & tainted canvas**: Semua gambar di-load dengan
  `crossOrigin="anonymous"`; jika gagal, fallback ke inisial teks.
- **Kesiapan font**: rendered pada server; fallback ke font sistem jika gagal.
- **Data sensitif**: Tidak ada token QR, token attendance, atau password
  yang ditampilkan ke teks kartu. Data hanya termasuk name, email,
  memberCode, status, issued date.
