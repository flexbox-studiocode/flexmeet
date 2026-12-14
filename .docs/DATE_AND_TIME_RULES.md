# Aturan Tanggal dan Waktu

FlexMeet memakai satu zona waktu kanonik: **Asia/Jakarta (WIB, UTC+7, tanpa DST)**.

## Helper kanonik

`src/lib/datetime.ts` (dipakai klien dan server):

- `WIB_TIME_ZONE = "Asia/Jakarta"`
- `jakartaTodayIso(now?: Date): string` — tanggal kalender `YYYY-MM-DD` hari ini
  di WIB, dihitung dari `Intl.DateTimeFormat` sehingga tidak bergantung pada zona
  waktu host/browser.
- `isValidCalendarDate(dateStr): boolean` — hanya menerima tanggal kalender nyata
  (`2026-02-30` ditolak).
- `isPastJakartaDate(dateStr, now?): boolean` — `true` bila tanggal valid dan lebih
  awal dari hari ini (WIB).

`src/server/time.ts`:

- `DEFAULT_TIMEZONE = "Asia/Jakarta (WIB)"` (nilai yang disimpan di kolom `timezone`).
- `jakartaDateTime(dateStr, "HH:mm")` — membentuk `Date` dengan offset `+07:00`.
- `assertMeetingDate(dateStr)` — melempar `VALIDATION_ERROR` bila format salah,
  atau `PAST_DATE_NOT_ALLOWED` (422) bila tanggal lampau.
- `assertMeetingTimes({ startsAt, endsAt, checkinOpensAt, checkinClosesAt, lateAfter })`
  — melempar `VALIDATION_ERROR` (422) untuk rentang waktu yang tidak masuk akal.

## Aturan yang ditegakkan

| Aturan | Klien | Server |
| --- | --- | --- |
| Default tanggal form = hari ini WIB | ya (`jakartaTodayIso`) | — |
| Input tanggal punya `min` = hari ini | ya | — |
| Tanggal lampau ditolak | ya (pesan inline, tanpa request) | `422 PAST_DATE_NOT_ALLOWED` |
| Seri: `endDate` ≥ `startDate` | ya | `422 INVALID_DATE_RANGE` |
| `endTime` > `startTime` | ya | `422 VALIDATION_ERROR` |
| `checkinCloseTime` > `checkinOpenTime` | ya | `422 VALIDATION_ERROR` |
| `checkinOpenTime` ≤ `lateAfterTime` ≤ `checkinCloseTime` | ya | `422 VALIDATION_ERROR` |

Tanggal hari ini tetap boleh dibuat (pertemuan hari ini belum tentu lampau).

## Kode error

| Kode | HTTP | Arti |
| --- | --- | --- |
| `PAST_DATE_NOT_ALLOWED` | 422 | Tanggal/jadwal di masa lampau |
| `INVALID_DATE_RANGE` | 422 | Tanggal akhir sebelum tanggal mulai |
| `VALIDATION_ERROR` | 422 | Validasi umum (format, rentang waktu) |
| `FORBIDDEN` | 403 | Bukan admin |
| `UNAUTHORIZED` | 401 | Tidak ada sesi valid |

## Catatan pengujian

- Uji batas tengah malam: `2026-12-13T16:59:59Z` = 13 Des 23:59:59 WIB, sedangkan
  `2026-12-13T17:00:00Z` = 14 Des 00:00 WIB.
- Untuk uji manual cepat: `TZ=Asia/Jakarta date +%F`.
