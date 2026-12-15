# Eagle Eye — Test Execution Report

**Audit Date:** 2026-12-15  
**Test Runner:** Vitest 3.2.7 (`npm run test:pg` against PostgreSQL 18.4 `opsvault_test`)  
**TypeScript:** `npx tsc --noEmit` — **PASS (0 errors)**  
**Production Build:** `npm run build` — **PASS**

## Automated Test Suite Results (Post-Fix Regression)

| Test File | Tests | Passed | Failed | Scope |
| :--- | :---: | :---: | :---: | :--- |
| `tests/audit-security-regression.test.ts` | 4 | 4 | 0 | SSRF, middleware local/cloud/CSRF, password change + recovery codes + secret preservation, rate limiting, auto-lock durations |
| `tests/auth-flow.test.ts` | 1 | 1 | 0 | Setup wizard, Master Password + TOTP + Recovery Codes, auto-lock |
| `tests/crypto.test.ts` | 4 | 4 | 0 | scrypt/HKDF, AES-256-GCM, AAD, tampering rejection, DEK wrap/unwrap |
| `tests/totp.test.ts` | 2 | 2 | 0 | Offline QR generation, TOTP verification & replay rejection |
| `tests/db-schema.test.ts` | 1 | 1 | 0 | Schema provisioning & encryption at rest |
| `tests/websites-manager.test.ts` | 3 | 3 | 0 | Websites CRUD, encryption, expiry alerts, custom fields |
| `tests/phase3-modules.test.ts` | 3 | 3 | 0 | Software Manager, Data Entry Tracker, Password Vault |
| `tests/addon-phase-a.test.ts` | 4 | 4 | 0 | Env Vault, Incident Logs, Runbooks |
| `tests/addon-phase-b.test.ts` | 3 | 3 | 0 | Dependencies, Health Ping (HTTP/TCP), Password Health |
| `tests/addon-phase-c.test.ts` | 4 | 4 | 0 | SSH/VPN, Licenses, Hardware Assets, Encrypted Backup/Restore |
| `tests/dashboard.test.ts` | 1 | 1 | 0 | Dashboard KPI aggregation & renewal boundaries |
| `tests/postgres.test.ts` | 2 | 2 | 0 | Occupied import rejection, transaction rollback, legacy v1 restore |
| **TOTAL** | **32** | **32** | **0** | **100% Pass Rate** |

## Commands to Run Tests
- Typecheck: `npx tsc --noEmit`
- Unit/SQLite-mocked suite: `npm test`
- Full PostgreSQL integration suite: `npm run test:pg` (requires local PostgreSQL on port `55438` with `opsvault_test` DB)
- Production build: `npm run build`
