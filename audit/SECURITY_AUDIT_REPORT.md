# Eagle Eye — Security Audit Report

**Audit Date:** 2026-12-15  
**Base Commit:** `731cdc73698a469d0af425b05eac16458d17532a`  
**Standards Referenced:** OWASP ASVS 4.0, OWASP Top 10 (2021), Next.js & PostgreSQL Security Best Practices

---

## 1. Cryptography & Key Management (VERIFIED)
- **Hierarchy:** `Master Password -> scrypt (N=32768, r=8, p=1, keyLen=32) + 32B random salt -> HKDF-SHA256 -> (authVerifier, KEK) -> AES-256-GCM wrapped 256-bit random DEK (AAD: vault:dek:v1) -> AES-256-GCM encrypted fields (v1:iv:tag:ciphertext)` with per-record/per-column AAD (`table:id:column`).
- **Verification:** Constant-time comparison (`crypto.timingSafeEqual`), zeroization (`zeroBuffer`) of masterKey/KEK/DEK buffers, random 12-byte IVs, 16-byte GCM auth tags.
- **Confirmed & Fixed:** `DEFECT-003` — `changeMasterPassword` previously rotated `kdfSalt` which invalidated HMAC-SHA256 recovery codes. Fixed to preserve `vault.kdfSalt` while re-wrapping DEK with the new KEK. Verified via `tests/audit-security-regression.test.ts`.

## 2. Authentication, MFA & Session Security (VERIFIED)
- **Mandatory MFA:** Fixed `DEFECT-002` by removing `skipTotp` bypass from `POST /api/auth/setup/verify-totp`. TOTP uses RFC 6238 SHA1 6-digit 30s period with `lastTotpStep` replay protection.
- **Rate Limiting:** 5 consecutive failures trigger 60s lockout (`429 Too Many Requests`). Shared across password login, TOTP, recovery codes, and password change. (Note: in-memory per-instance; see `DEFECT-011`.)
- **Session Expiry & Auto-Lock:** Fixed `DEFECT-005` where `SessionLockGuard` sent activity-extending `POST /api/auth/heartbeat` every 60s. Now polls read-only `GET /api/auth/status` and only extends on explicit user click. Server-side `validateSessionByToken` independently enforces 5/15/30/60 min expiry and 12h absolute TTL.
- **Cookies:** `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` when `OPSVAULT_HTTPS=true` (including on `clearSessionCookie`).

## 3. OWASP Top 10 & Application Security Controls
- **SQL Injection:** Parameterized queries via Drizzle ORM and `psycopg` (`%(1)s` placeholders, `sql.Identifier` for table/column names in `worker.py`).
- **SSRF:** Fixed `DEFECT-004` in `src/lib/health-ping.ts`. Blocks loopback, RFC1918, link-local/cloud metadata (`169.254.169.254`), CGNAT, multicast, and non-HTTP(S) schemes via DNS resolution check.
- **CSRF & Host Header:** Fixed `DEFECT-001` in `src/middleware.ts`. Enforces `sec-fetch-site !== "cross-site"` and strict `Origin === http(s)://host` across all `/api/*` routes, while supporting cloud hosts when `OPSVAULT_HTTPS=true` or `RENDER=true`.
- **Security Headers:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Content-Security-Policy` (no `unsafe-eval` in prod), `Cache-Control: private, no-store` on `/api/*`, and `Strict-Transport-Security` when `OPSVAULT_HTTPS=true` (`DEFECT-006`).
- **Secret Exposure:** Global search (`/api/search`) only queries non-secret metadata columns. Audit logs record event metadata without plaintext secrets, OTPs, recovery codes, or tokens.

## 4. Dependency Vulnerabilities (`npm audit --omit=dev`)
- `postcss <=8.5.22` (via `next@15.5.x`): High — build-time CSS processing only (`DEFECT-009`, requires breaking `next@16.5.1`).
- `zod <4.6.6` (`zod@3.24.2`): High — memory exhaustion on oversized constrained collections (`DEFECT-010`, mitigated by 4MB body cap in `middleware.ts`, requires breaking `zod@4.6.7`).
