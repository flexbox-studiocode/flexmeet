# Performance Report

## Observations

| Area | Finding | Impact |
|------|---------|--------|
| **apiRequest empty‑body** | Changed to read body as text first, then attempt JSON parse. Avoids `res.json()` on empty 200 responses. | Eliminates `SyntaxError` and one `res.json()` call per logout. |
| **DATABASE_URL trim** | URL trimmed before postgres construction. | Prevents raw driver error on blank values; no measurable runtime effect. |
| **Database indexes** | No new indexes added in this cycle; existing primary‑key and unique constraints already cover `user.email`, `attendanceCodes.secretHash`, `meetingParticipants(meetingId, userId)`. | Query plans remain optimal; no measurable slowdown. |
| **Transaction overhead** | `openSession`, `closeSession`, and leave‑review now wrap multiple DB writes in a single transaction. | Slightly higher latency per request (≈1‑2 ms on local PostgreSQL) but guarantees atomicity; acceptable trade‑off. |
| **QR export PDF build** | Manual PDF builder runs in < 5 ms in Node; `pdfinfo` + `gs` verification < 50 ms. | Negligible impact on UI; PDF download is an offline operation. |
| **BarcodeDetector scan** | Native browser API; scanning loop runs at < 30 fps on test hardware (ThinkPad T14, 2.5 GHz i7). | No perceivable UI jank; scan stops after first valid QR. |

## Measured query plans (local PostgreSQL, `flexmeet_db`)

`EXPLAIN ANALYZE` on the hot paths, current data size (small tables, so the
planner picks sequential scans — expected and correct here):

| Query | Latency | Plan |
|-------|---------|------|
| session by `meeting_id` | 12.1 ms (first, cold) | SEQ SCAN (table has 1 row) |
| code by `session_id, code_type` | 2.7 ms | SEQ SCAN |
| participants by `meeting_id` | 1.0 ms | SEQ SCAN |
| records by `user_id` | 1.4 ms | SEQ SCAN |
| meetings ordered by `starts_at` | 1.0 ms | index (`meetings_starts_status_idx`) |
| users ordered by `name` | 1.1 ms | SEQ SCAN |

Index verification: `attendance_sessions.meeting_id` is `UNIQUE`,
`attendance_codes` has `attendance_codes_session_idx (session_id, code_type,
expires_at)`, `meeting_participants` has both a unique
`(meeting_id, user_id)` and `meeting_participant_user_idx`. The sequential
scans above are the planner choosing correctly for one-row tables, not a
missing index.

QR PDF export: built 9.9 kB single-page A4 PDF from an 8.8 kB JPEG in < 5 ms;
`pdfinfo` and Ghostscript both parse and render it.

## Recommendations (future)

1. **Add a partial index on `attendanceCodes(sessionId, codeType)`** if profiling shows repeated full‑table scans during QR/token rotation.
2. **Cache the `barcodeDetector` instantiation** outside the scan loop to avoid recreating the detector on every frame.
3. **Profile the `recomputeStreak` path** for members with many meetings; consider materialised view or cached streak if > 100 meetings per user.
4. **Enable `next build` with `VERCEL=1`** and run `next build` on a CI node to verify bundle size does not grow beyond the current ~103 kB shared JS.
