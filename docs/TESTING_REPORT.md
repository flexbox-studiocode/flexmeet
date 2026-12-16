# Laporan Pengujian

Tanggal verifikasi: 16 Desember 2026.

## Hasil

- `npx tsc --noEmit`: PASS.
- `npm run lint`: PASS.
- `npm test`: PASS — 28 file, 206 test, termasuk PostgreSQL nyata.
- `npm run build`: PASS.
- `npx vitest run tests/integration/attendance.test.ts`: PASS — 7 test PostgreSQL.
- `npx playwright test`: 26 PASS pada run terakhir; 2 gagal karena kontrak lama dan dev-server `.next` hot-reload issue. Kontrak lama sudah diperbarui; ulangi full run dari clean dev server sebelum release.

## Coverage

Attendance: open, server QR/token issuance, QR check-in, token check-in, duplicate, wrong token, non-participant, rotation/revocation, close/finalization, completed/cancelled read-only.

Leave: meeting/period submit, date validation, overlap, participant guard, present/late guard, admin approval/rejection, excused attendance preservation, audit, private evidence, member history.

UI: reusable 24-hour picker, keyboard/popover behavior, period leave form, success popup after API success, admin unified leave list/detail.

## Limitation

Browser suite still needs one clean full run after dev server restart. No bug-free claim.
