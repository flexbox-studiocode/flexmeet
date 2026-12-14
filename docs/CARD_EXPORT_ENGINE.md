# Engine Ekspor Kartu FlexBox

> **FlexMeet** — untuk penggunaan pengembangan dan QA lokal saja. Tidak ada
> penyebaran ke VPS/Coolify, DNS, database produksi, email real, atau webhook
> produksi.

## 1. Arsitektur Umum

Satu **scene model** menjadi sumber kebenaran untuk kedua backend:
- **Canvas 2D** — menghasilkan PNG / JPEG / WebP / PDF blob.
- **SVG vektor** — menghasilkan string `<svg>` tanpa skrip.

### Aliran Data

1. **Scene dibuat** dari data member/streak (`src/lib/card/member-card.ts`,
   `src/lib/card/streak-card.ts`).
2. **Gambar di-load** dengan `crossOrigin="anonymous"` (render.js).
3. **Canvas 2D** merekam scene (`scene.ts` → `drawScene`).
4. **SVG** dibuat dari elemen terstruktur (`scene.ts` → `sceneToSvg`).
5. **Blob/Download** melalui `export.ts` (`exportCard`, `downloadBlob`).

## 2. Modul Utama

### `src/lib/card/types.ts`

- `PdfPageSize` — `{ width: number; height: number }` dalam point (1pt = 0.3528mm).
- `ID1_MM = { width: 85.6; height: 53.98 }` — millimeter fisik ID-1.
- `ID1_PX_300 = { width: 1011; height: 638 }` — pixel 300 DPI.
- `CardExportOptions = { format: ExportFormat; filename: string; pdfPageSize? }`.
- `ExportFormat = "png" | "jpeg" | "webp" | "svg" | "pdf"`.
- `BlobResult = { blob: Blob; mimeType: string; url?: string }`.

### `src/lib/card/export.ts`

Fungsi ekspor utama:

| Fungsi | Deskripsi |
|--------|-----------|
| `exportCard(canvas, options)` | Mengembalikan `{ blob, mimeType, url }`. |
| `downloadBlob(blob, mimeType, format)` | Memicu `a.download` di browser. |
| `revokeExportUrl(url)` | Me-revoke object URL jika ada. |
| `idCardFileName(name, format)` | Mengembalikan `"kartu-anggota-{sanitized}.{fmt}"`. |
| `streakCardFileName(name, streak, format)` | Mengembalikan `"streak-flexmeet-{sanitized}.{fmt}"`. |
| `svgFromDataUrl(dataUrl, width, height)` | Membangun `<svg>` dengan image data URL tersemat. |
| `buildSvgCard(width, height, elements)` | Membangun string `<svg>` vektor dari elemen. |

### `src/lib/card/scene.ts`

- `CardScene` — `{ width: number; height: number; elements: SceneElement[] }`.
- `SceneElement` — union rect/circle/text/image/path + gradient.
- `BRAND` — warna tetap navy/blue.
- `drawScene(ctx, scene, images)` — rendering ke CanvasRenderingContext2D.
- `sceneToSvg(scene)` — mengubah scene ke string SVG murnak (vecor).

### `src/lib/card/member-card.ts`

- `memberIdentityScene(member, side)` — scene ID-1 landscape (front/back).
- Elemen: gradient, circle dekoratif, avatar (clip circle), text name/code/status.

### `src/lib/card/streak-card.ts`

- `STREAK_CARD_SIZES` — `{ width: number; height: number }` untuk 3 ukuran.
- `streakAchievementScene(member, streak, size)` — scene untuk 3 ukuran kartu.

### `src/lib/card/render.ts`

- `loadSceneImages(scene)` — mem-load gambar href ke `HTMLImageElement` map.
- `drawSceneToContext(ctx, scene)` — load images then draw.
- `renderSceneToCanvas(scene, pixelRatio)` — return `HTMLCanvasElement`.
- `renderSceneToSvg(scene)` — return SVG string.

### `src/lib/card/utils.ts`

- `sanitizeFilename(str)` — membersihkan karakter berbahaya dari nama file.
- `getMimeType(format)` — mapping format ke MIME.

## 3. Format Export per Fitur

### PNG / JPEG / WebP

- Diberikan canvas element hasil `renderSceneToCanvas`.
- `canvas.toBlob(cb, mimeType, quality)` → `Blob`.
- `downloadBlob(blob, filename)` → `<a href>` trigger.

### SVG

- Dari `sceneToSvg(scene)` → string `<svg>`.
- Wrapped `Blob([svgContent], { type: "image/svg+xml;charset=utf-8" })`.
- Tidak ada skrip, tidak ada resource eksternal.

### PDF

- Struktur PDF hand-roll (tidak menggunakan jspdf dependency).
- Header: `%PDF-1.4`.
- Halaman satu: MediaBox dihitung dari `pdfPageSize` (default ID-1: 242.65 × 153.01 pt).
- Sumber daya gambar: DCTDecode (JPEG embed) dari `canvas.toDataURL("image/jpeg", quality)`.
- Xref byte offsets dihitung otomatis.
- `trailer` dan `startxref` penutup.

## 4. Keamanan & Privasi

- **Tainted canvas**: Semua gambar di-load dengan `crossOrigin="anonymous"`.
  Jika gagal, fallback ke placeholder (inisial teks).
- **Data sensitif**: Tidak ada token QR, token attendance, atau password
  yang diedit ke canvas/SVG/PDF.
- **Object URL**: Telah direvoke setelah download (`URL.revokeObjectURL`).
- **Sanitasi nama file**: `sanitizeFilename` menghapus karakter `/` dan lain.

## 5. Penggunaan API

```ts
import { exportCard, downloadBlob, idCardFileName } from "@/lib/card/export";

// ID card example
const canvas = await renderSceneToCanvas(memberIdentityScene(member, "front"));
const res = await exportCard(canvas, {
  format: "pdf",
  filename: idCardFileName(member.name, "pdf"),
  pdfPageSize: { width: 242.65, height: 153.01 },
});
downloadBlob(res.blob, res.mimeType);
```

## 6. Debugging

- `npx vitest run tests/unit/card-export.test.ts` — 29 unit test.
- Lihat `tests/unit/card-export.test.ts` untuk kontole setiap format.
- Gunakan Playwright untuk verifikasi browser export visual.
