# Security Audit Report

## Overview
Focused on authentication, session handling, QR/token lifecycle, evidence storage, and database integrity.

## Findings & Fixes

| ID | Finding | Severity | Fix | Status |
|----|---------|----------|-----|--------|
| A1 | Sign‑in exposed banned/suspended status before password verification — email enumeration + status leakage. | High | Removed pre‑check; credentials verified first, status evaluated afterward; session revoked if blocked. | Fixed |
| A2 | Sign‑out returned HTTP 200 even if backend session revoke failed; leaked cookies lingered, so a refresh re‑hydrated the session. | High | Sign‑out always clears Better‑Auth session cookies in the catch block; `__Secure‑` cookies get `Secure` flag on HTTPS. | Fixed |
| A3 | Clear‑text token not printed; QR images exported as binary blobs without secret text. | Low | PDF builder embeds only the QR image; no raw secret string written into PDF text. | Fixed |
| A4 | `DATABASE_URL` could pass whitespace/blank to postgres driver, leaking raw connection‑string errors. | Medium | URL trimmed before driver construction; blank value fails with safe message. | Fixed |
| B1 | Leave‑review changes (leave status, attendance record, audit log, streak) were separate DB operations — partial failure risked inconsistent state. | High | All changes now run inside one transaction; streak recomputed after commit. | Fixed |
| B2 | `closeSession` finalised attendance records outside the transaction; meeting could be marked `completed` with missing rows. | Medium | Participant finalisation moved inside the same transaction. | Fixed |
| B3 | `regenerateQr` rotated only QR, leaving old backup token valid. | Medium | QR and backup token rotated atomically in one transaction. | Fixed |
| B4 | Evidence file orphaned when DB write failed after file write; superseded files never removed. | Medium | New file removed if DB write fails; old file removed only after row points at new one. | Fixed |
| C1 | Backup token schema enforced exactly 8 digits even though admin allows 6‑12. | Low | Schema now accepts 6–12 digits; server already enforced range. | Fixed |
| C2 | Meeting participant duplicate IDs caused unique‑index violation → HTTP 500. | Medium | Participant IDs deduplicated before insert. | Fixed |

## Remaining Risks
- **ReDoS**: `saveEvidenceFromDataUrl` regex (`/^data:([^;]+);base64,(.*)$/s`) is theoretically vulnerable on malicious input; input size is bounded by browser preview limits.
- **Evidence access control**: Enforced server‑side via `/api/evidence/<id>` owner/admin check; client only renders URL.
- **Rate limiting**: Check‑in attempts rate‑limited to 10 per user per minute.
- **Secrets**: Never committed; `.env.local`, `.data/` untracked; API keys loaded via tmpfs env provider (not in `.env`).

## Recommendations
1. Add per‑user rate limiting on login/sign‑in (currently not applied).
2. Replace evidence regex with a stricter base64 data‑URL parser to eliminate ReDoS risk.
3. Add audit‑log retention policy for `audit_logs`.
