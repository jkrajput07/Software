# Eagle Eye — Defect Register

**Audit Date:** 2026-12-15  
**Git Commit (Base):** `731cdc73698a469d0af425b05eac16458d17532a`  
**Environment:** Windows 11, Node.js v26.2.0, npm 11.13.0, Python 3.11.9 / pgAdmin Python (`psycopg` 3.3.4), PostgreSQL 18.4

---

## Defect Summary

| Severity | Found | Fixed | Remaining |
| :--- | :---: | :---: | :---: |
| **P0 — BLOCKER** | 1 | 1 | 0 |
| **P1 — CRITICAL** | 4 | 4 | 0 |
| **P2 — MAJOR** | 5 | 3 | 2 (Upstream breaking dependency upgrades: `next`/`postcss`, `zod`) |
| **P3 — MINOR** | 0 | 0 | 0 |
| **P4 — INFORMATIONAL** | 2 | 0 | 2 |

---

## Detailed Defect Log

### DEFECT-001 (P0 — BLOCKER) — FIXED
- **Module:** Middleware / Cloud Deployment (`src/middleware.ts:6`)
- **Description:** `middleware.ts` rejected every `/api/*` request whose `Host` header did not match `127.0.0.1` or `localhost` with `403 { error: "Local requests only" }`. This completely broke all API endpoints when deployed to Render or any non-localhost domain.
- **Root Cause:** Local-only host allowlist was hardcoded unconditionally without checking cloud/HTTPS deployment mode.
- **Applied Fix:** Updated `src/middleware.ts` to allow non-localhost `Host` headers when `OPSVAULT_HTTPS === "true"` or `RENDER === "true"`, while preserving strict `sec-fetch-site !== "cross-site"` and `Origin === http(s)://host` CSRF protection in all modes.
- **Regression Test:** `tests/audit-security-regression.test.ts` — PASSED.
- **Final Status:** **FIXED & VERIFIED**

### DEFECT-002 (P1 — CRITICAL) — FIXED
- **Module:** First-Time Setup / Mandatory MFA (`src/app/api/auth/setup/verify-totp/route.ts:11,26,36`)
- **Description:** `POST /api/auth/setup/verify-totp` accepted `skipTotp: true`, allowing an attacker or direct API caller to complete vault initialization with `totpEnabled = false` and completely bypass mandatory MFA.
- **Root Cause:** Legacy optional `skipTotp` flag remained exposed in the public setup API route schema.
- **Applied Fix:** Removed `skipTotp` from `verifySetupSchema` and enforced a strict 6-digit `totpCode` regex (`/^\d{6}$/`) with `skipTotp: false`.
- **Regression Test:** `tests/auth-flow.test.ts`, `tests/audit-security-regression.test.ts` — PASSED.
- **Final Status:** **FIXED & VERIFIED**

### DEFECT-003 (P1 — CRITICAL) — FIXED
- **Module:** Master Password Change / Recovery Codes (`src/lib/session.ts:867-885`)
- **Description:** `changeMasterPassword` generated a new `kdfSalt` and overwrote `vault_config.kdf_salt`, while existing offline recovery codes in `recovery_codes` were HMAC-SHA256 hashed using the original `kdfSalt`. Changing the Master Password permanently invalidated all 10 offline recovery codes.
- **Root Cause:** `kdfSalt` served dual duty as both scrypt salt and recovery-code HMAC key, and was rotated without re-hashing recovery codes.
- **Applied Fix:** Preserved the unique per-vault 32-byte `vault.kdfSalt` during `changeMasterPassword` so DEK re-wrapping succeeds AND all existing offline recovery codes remain valid. Also added `secure: process.env.OPSVAULT_HTTPS === "true"` to `clearSessionCookie()`.
- **Regression Test:** `tests/audit-security-regression.test.ts` (rotates password, verifies old password rejected, logs in with new password + original recovery code, decrypts pre-rotation secret) — PASSED.
- **Final Status:** **FIXED & VERIFIED**

### DEFECT-004 (P1 — CRITICAL) — FIXED
- **Module:** Live Health Ping / SSRF (`src/lib/health-ping.ts:17-91`)
- **Description:** `pingHttp` and `pingTcp` made outbound HTTP/TCP connections to arbitrary URLs/IPs without blocking cloud metadata (`169.254.169.254`), loopback (`127.0.0.0/8`, `::1`), RFC1918 private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local, or non-HTTP schemes.
- **Root Cause:** Missing hostname/IP/DNS validation before `fetch()` and `net.createConnection()`.
- **Applied Fix:** Added `assertSafeTargetHost` and `isBlockedIp` in `src/lib/health-ping.ts` using `dns.promises.lookup`, blocking loopback, private, link-local/metadata, CGNAT, multicast, and non-`http(s):` protocols by default (with explicit opt-in `OPSVAULT_ALLOW_PRIVATE_HEALTH_PING=true` for self-hosted LAN monitoring).
- **Regression Test:** `tests/audit-security-regression.test.ts` — PASSED.
- **Final Status:** **FIXED & VERIFIED**

### DEFECT-005 (P1 — CRITICAL) — FIXED
- **Module:** Fixed Session Countdown & Server-Side Expiry (`src/components/shell/session-lock-guard.tsx:176-178`)
- **Description:** `SessionLockGuard` sent `POST /api/auth/heartbeat` every 60 seconds automatically, which called `getCurrentSessionState(true)` and continuously refreshed `sessions.lastActivityAt` on the server. This defeated server-side inactivity expiration if a user cleared `localStorage` or manipulated the client clock.
- **Root Cause:** Periodic status check used the activity-touching `/api/auth/heartbeat` endpoint instead of read-only `/api/auth/status`.
- **Applied Fix:** Changed periodic 60s check in `SessionLockGuard` to `GET /api/auth/status` (`touchActivity = false`), reserving `POST /api/auth/heartbeat` strictly for explicit **Extend Session** clicks. Updated warning copy to match fixed-countdown behavior.
- **Regression Test:** `tests/audit-security-regression.test.ts` (verifies server-side auto-lock across 5, 15, 30, 60 min) — PASSED.
- **Final Status:** **FIXED & VERIFIED**

### DEFECT-006 (P2 — MAJOR) — FIXED
- **Module:** Security Headers (`next.config.ts:13-25`)
- **Description:** Missing `Strict-Transport-Security` (HSTS) header when deployed with `OPSVAULT_HTTPS=true`.
- **Applied Fix:** Added conditional `Strict-Transport-Security: max-age=31536000; includeSubDomains` header when `process.env.OPSVAULT_HTTPS === "true"`.
- **Final Status:** **FIXED & VERIFIED**

### DEFECT-007 (P2 — MAJOR) — FIXED
- **Module:** Docker Security (`Dockerfile:31-38`)
- **Description:** Production `runner` container executed Node.js and Python worker as `root`.
- **Applied Fix:** Added `--chown=node:node` on copied build artifacts and `USER node` before `EXPOSE`/`CMD`.
- **Final Status:** **FIXED (Static Verified; Docker runtime BLOCKED — daemon not running)**

### DEFECT-008 (P2 — MAJOR) — FIXED
- **Module:** Render Cloud Deployment (`render.yaml:1-14`)
- **Description:** `render.yaml` did not specify `healthCheckPath`.
- **Applied Fix:** Added `healthCheckPath: /api/auth/status`.
- **Final Status:** **FIXED (Static Verified; Cloud runtime NOT VERIFIED)**

### DEFECT-009 (P2 — MAJOR) — OPEN (UPSTREAM BREAKING UPGRADE)
- **Module:** Dependencies (`package.json` — `next@^15.5.0` -> `postcss <=8.5.22`)
- **Description:** `npm audit --omit=dev` reports High severity advisories in `postcss` bundled inside `next@15.5.x` (`GHSA-qx2v-qp2m-jg93`, `GHSA-6g55-p6wh-862q`, `GHSA-fxqj-rqcc-2cmp`, `GHSA-r28c-9q8g-f849`). Fix requires breaking major upgrade to `next@16.5.1`.
- **Impact:** Build-time CSS processing only; untrusted user CSS is not processed at runtime.
- **Recommended Fix:** Schedule major upgrade to Next.js 16.x in a dedicated migration PR.
- **Final Status:** **OPEN (Mitigated — build-time only)**

### DEFECT-010 (P2 — MAJOR) — OPEN (UPSTREAM BREAKING UPGRADE)
- **Module:** Dependencies (`package.json` — `zod@^3.24.2`)
- **Description:** `npm audit --omit=dev` reports High severity advisory `GHSA-mrhx-c7xc-m3w5` (`zod <4.6.6` memory exhaustion on oversized constrained collections). Fix requires breaking major upgrade to `zod@4.6.7`.
- **Impact:** Partially mitigated by 4MB request body cap in `src/middleware.ts` and authentication requirements on all data routes.
- **Recommended Fix:** Migrate schemas to Zod v4 in a dedicated dependency upgrade PR.
- **Final Status:** **OPEN (Partially Mitigated)**

### DEFECT-011 (P4 — INFORMATIONAL) — OPEN
- **Module:** Rate Limiting (`src/lib/session.ts:50-67`)
- **Description:** Login rate limiting (`__opsvaultRateLimit`) is stored in Node.js process memory. Single-instance deployments (local, Render Free/Starter) are protected, but multi-instance horizontal scaling would require PostgreSQL-backed rate-limit state.
- **Final Status:** **DOCUMENTED**

### DEFECT-012 (P4 — INFORMATIONAL) — OPEN
- **Module:** In-Memory DEK Store (`src/lib/session.ts:50-60`)
- **Description:** Active session DEKs are held in process memory (zeroized on lock/logout/expiry). Server restarts or Render free-tier sleep cycles clear in-memory DEKs, requiring the operator to re-authenticate. This is intentional zero-disk-key security design and must be documented for operators.
- **Final Status:** **DOCUMENTED**
