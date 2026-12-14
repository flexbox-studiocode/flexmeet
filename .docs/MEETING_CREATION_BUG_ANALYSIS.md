# Analisis Bug Pembuatan Pertemuan (Admin)

Dokumen ini menggantikan analisis awal yang bersifat dugaan. Semua pernyataan di
bawah adalah hasil verifikasi langsung pada instance lokal (PostgreSQL
`127.0.0.1:5432/flexmeet_db`) pada 2026-12-14 WIB.

## 1. Gejala yang dilaporkan

Saat admin mengisi form di `/admin/meetings/new` lalu menekan "Simpan pertemuan",
UI menampilkan `Runtime ApiError: Khusus admin.`

Pesan itu berasal dari `requireAdmin()` di `src/server/http.ts` (HTTP 403,
`{ code: "FORBIDDEN", message: "Khusus admin." }`).

## 2. Apa yang berhasil direproduksi

| Langkah verifikasi | Hasil |
| --- | --- |
| `SELECT id, email, role FROM "user"` di `flexmeet_db` | `admin@flexbox.local` → `role = 'admin'`; `nara@flexbox.local` → `role = 'member'` |
| `POST /api/auth/sign-in/email` dengan kredensial admin (curl) | `200`, body berisi `"role":"admin"`, cookie `better-auth.session_token` + `better-auth.session_data` ter-set |
| `GET /api/bootstrap` dengan cookie admin | `200`, `session.user.role = "admin"` |
| `POST /api/admin/meetings` dengan cookie admin (curl, tanggal valid) | `201 Created`, baris tersimpan di `meetings` + `attendance_sessions` |
| Login admin di browser (Playwright, `127.0.0.1:3300`) lalu submit form | `201 Created`, redirect ke `/admin/meetings` |

Kesimpulan: pada instance yang diuji, jalur autentikasi → sesi → `requireAdmin`
→ insert PostgreSQL **bekerja**. Error `Khusus admin.` **tidak tereproduksi**.

## 3. Penyebab yang TIDAK terbukti

Analisis awal menyebut `role` admin mungkin `NULL`/`'user'`. Itu **tidak
terbukti** di instance ini: kolom `role` terisi `admin` dan token sesi membawa
`role: "admin"` dengan benar. Hipotesis tersebut tidak boleh dipakai sebagai
klaim akar masalah.

Kemungkinan penyebab yang masih terbuka (belum dapat dibuktikan dari data yang
ada, sehingga **tidak** diklaim sebagai akar masalah):

- Lingkungan berbeda: akun admin di instance lain (mis. staging/produksi) tidak
  memiliki `role = 'admin'` sehingga `getActor` memetakannya ke `member`.
- Sesi lama/stale: cookie sesi dari sebelum perubahan role masih beredar.
- Dua tab/dua peran: tab admin yang sesinya sudah digantikan login member di tab
  lain akan mendapat 403 dari server meskipun UI masih menampilkan shell admin.

## 4. Bug nyata yang ditemukan dan diperbaiki

1. **Tanggal form hardcoded di masa lampau.** `src/app/(admin)/admin/meetings/new/page.tsx`
   memakai `date` default `"2026-12-12"` (one-time) / `"2026-12-19"` (recurring)
   dan `endDate` `"2027-01-30"`. Pada 2026-12-14 tanggal itu sudah lampau
   sehingga form mengirim jadwal yang salah. Sekarang default diambil dari
   `jakartaTodayIso()` dan `endDate` dikosongkan.
2. **Tidak ada validasi tanggal lampau.** Ditambahkan di klien
   (`isPastJakartaDate`) dan di server (`assertMeetingDate` →
   `PAST_DATE_NOT_ALLOWED`, HTTP 422) untuk endpoint one-time dan series.
3. **Kegagalan submit tidak tertangani.** `handleSubmitForm`/`handleSaveSeries`
   hanya memakai `try/finally` tanpa `catch`, sehingga error API muncul sebagai
   unhandled rejection (`Runtime ApiError`) dan form kehilangan konteks. Sekarang
   ada `catch`, pesan inline yang dipetakan (`apiErrorMessage`), nilai form tetap
   dipertahankan, tidak ada redirect saat gagal, dan tombol tidak dobel-klik.
4. **Race kondisi sesi.** `refresh()` di `FlexMeetContext` menulis state tanpa
   urutan, sehingga respons 401 bootstrap yang lebih lambat dapat menimpa sesi
   yang baru berhasil login. Ditambahkan penomoran urutan (`refreshSeq`).
   Pada 401/403 di form, sesi dibaca ulang agar UI tidak terus menampilkan admin
   yang sudah tidak valid.
5. **Kebocoran informasi.** Respons 401 `POST /api/auth/sign-in/email` menyertakan
   field `debug` berisi pesan internal. Field tersebut dihapus.

## 5. Perbaikan (ringkas)

- `src/lib/datetime.ts` — helper `jakartaTodayIso`, `isValidCalendarDate`,
  `isPastJakartaDate` berbasis `Intl` dengan `timeZone: "Asia/Jakarta"`.
- `src/server/errors.ts` — `Errors.pastDate()` (`PAST_DATE_NOT_ALLOWED`, 422) dan
  `Errors.invalidDateRange()` (`INVALID_DATE_RANGE`, 422).
- `src/server/time.ts` — `assertMeetingDate`, `assertMeetingTimes`.
- `src/app/api/admin/meetings/route.ts` dan
  `src/app/api/admin/meeting-series/route.ts` — memanggil helper di atas sebelum
  insert apa pun; `requireAdmin` tetap wajib.
- `src/lib/api/client.ts` — `apiErrorMessage(err)` memetakan 401/403/409/422/429/5xx.
- `src/app/(admin)/admin/meetings/new/page.tsx` — default tanggal WIB, `min` pada
  input tanggal, blokir tanggal lampau, validasi rentang seri, `catch` + error inline.
- `src/context/FlexMeetContext.tsx` — `refreshSeq` mencegah respons usang menimpa state.
- `src/app/api/auth/sign-in/email/route.ts` — hapus field `debug`.

## 6. Bukti verifikasi setelah perbaikan (curl, WIB 2026-12-14)

| Skenario | Hasil |
| --- | --- |
| Admin, tanggal kemarin (`2026-12-13`) | `422 PAST_DATE_NOT_ALLOWED` |
| Admin, tanggal hari ini | `201` |
| Admin, tanggal besok | `201` |
| Member, tanggal hari ini | `403 FORBIDDEN` |
| Tanpa sesi | `401 UNAUTHORIZED` |
| Seri mulai tanggal lampau | `422 PAST_DATE_NOT_ALLOWED` |
| Seri `endDate` < `startDate` | `422 INVALID_DATE_RANGE` |
| Seri valid (hari ini s.d. besok) | `201`, 1 occurrence, `startsAt = 2026-12-14T02:00:00Z` (09:00 WIB) |
| `lateAfterTime` di luar jendela check-in | `422` |

## 7. Regression test

- `tests/unit/datetime.test.ts` — batas tengah malam WIB/UTC, rollover bulan/tahun,
  tahun kabisat, tanggal tidak valid.
- `tests/unit/api-client.test.ts` — pemetaan pesan 401/403/409/422/429/5xx.
- `tests/e2e-http/real-http.spec.ts` — tanggal default WIB + persistensi,
  tanggal lampau ditolak API dan diblokir form (tanpa request), seri berulang
  (valid & `end < start`), otorisasi guest 401 / member 403.

## 8. Tindak lanjut

Jika `Khusus admin.` muncul lagi di lingkungan lain, langkah diagnosis:

1. `SELECT email, role FROM "user" WHERE email = '<akun admin>'` di DB instance tersebut.
2. Logout lalu login ulang (hapus cookie `better-auth.*`) untuk membuang sesi stale.
3. Periksa `GET /api/bootstrap` — `session.user.role` harus `"admin"`.
