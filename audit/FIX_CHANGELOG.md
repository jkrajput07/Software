# Eagle Eye — Fix Changelog

**Audit Date:** 2026-12-15  
**Base Commit:** `731cdc73698a469d0af425b05eac16458d17532a`

| File | Defect ID | Change Summary |
| :--- | :--- | :--- |
| `src/middleware.ts` | DEFECT-001 | Allowed non-localhost `Host` when `OPSVAULT_HTTPS=true` or `RENDER=true` while preserving strict CSRF (`sec-fetch-site` + `Origin`) enforcement. |
| `src/app/api/auth/setup/verify-totp/route.ts` | DEFECT-002 | Removed `skipTotp` bypass from setup verification schema; strictly requires 6-digit TOTP code. |
| `src/lib/session.ts` | DEFECT-003 | Preserved `vault.kdfSalt` during `changeMasterPassword` so offline recovery codes remain valid; added `secure` flag to `clearSessionCookie`. |
| `src/lib/health-ping.ts` | DEFECT-004 | Added DNS/IP SSRF protection blocking loopback, RFC1918, link-local/metadata (`169.254.169.254`), CGNAT, multicast, and non-HTTP(S) schemes unless `OPSVAULT_ALLOW_PRIVATE_HEALTH_PING=true`. |
| `src/components/shell/session-lock-guard.tsx` | DEFECT-005 | Switched 60s background check from `POST /api/auth/heartbeat` to read-only `GET /api/auth/status` so server-side auto-lock is not silently extended; updated warning text. |
| `next.config.ts` | DEFECT-006 | Added `Strict-Transport-Security: max-age=31536000; includeSubDomains` when `OPSVAULT_HTTPS=true`. |
| `Dockerfile` | DEFECT-007 | Configured `--chown=node:node` and `USER node` for non-root container execution. |
| `render.yaml` | DEFECT-008 | Added `healthCheckPath: /api/auth/status`. |
| `tests/audit-security-regression.test.ts` | New Suite | Added automated regression tests covering SSRF, middleware local/cloud/CSRF, master password rotation + recovery code + secret preservation, rate limiting, and server-side auto-lock durations. |
