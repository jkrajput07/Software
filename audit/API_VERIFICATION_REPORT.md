# Eagle Eye — API Verification Report

**Total Registered API Routes:** 36 route handlers under `src/app/api/`  
**Global Middleware:** `src/middleware.ts` applies to `/api/:path*` — enforces Host/Origin/CSRF (`403`), body size limits (`413`: 64MB for `/api/backup/restore`, 4MB for all other routes), and `Cache-Control: private, no-store`.

## API Inventory & Verification Summary

| Route | Methods | Auth Required | Validation | Status |
| :--- | :--- | :---: | :--- | :--- |
| `/api/auth/setup/init` | POST | No (uninit only) | Zod | PASS (Unit + PG) |
| `/api/auth/setup/verify-totp` | POST | Pending setup session | Zod (strict 6-digit TOTP; `skipTotp` removed) | PASS (Fixed DEFECT-002) |
| `/api/auth/login` | POST | No | Zod + rate limit | PASS (Unit + PG) |
| `/api/auth/verify-mfa` | POST | Pending MFA session | Zod (TOTP / recovery) + rate limit | PASS (Unit + PG) |
| `/api/auth/logout` | POST | Session cookie | Revokes session + clears cookie | PASS (Code + Unit) |
| `/api/auth/lock` | POST | Session cookie | Locks session + purges DEK | PASS (Unit + PG) |
| `/api/auth/status` | GET | Optional | Read-only (`touchActivity=false`) | PASS (Unit + PG) |
| `/api/auth/heartbeat` | POST | Active session | Extends session (`touchActivity=true`) | PASS (Fixed DEFECT-005) |
| `/api/auth/settings` | PATCH | Active session | Zod (`autoLockMinutes`, `workspaceName`) | PASS (Unit + PG) |
| `/api/auth/change-password` | POST | Active session + TOTP | Zod + rate limit + atomic DEK re-wrap | PASS (Fixed DEFECT-003) |
| `/api/dashboard` | GET | Active session | Aggregates KPIs + expiry alerts | PASS (PG) |
| `/api/health-ping` | POST | Active session | SSRF-protected HTTP/TCP ping | PASS (Fixed DEFECT-004) |
| `/api/search` | GET | Active session | Parameterized `ilike` on non-secret cols | PASS (Code + Schema) |
| `/api/backup/export` | GET | Active session | AES-256-GCM `opsvault-postgres-v2` | PASS (PG) |
| `/api/backup/restore` | POST | Active session | Atomic PG restore + `clearAllInMemoryKeys` | PASS (PG) |
| `/api/websites`, `/[id]`, `/[id]/custom-fields` | GET, POST, PATCH, DELETE | Active session | Zod + AES-256-GCM | PASS (PG) |
| `/api/software`, `/[id]`, `/[id]/custom-fields` | GET, POST, PATCH, DELETE | Active session | Zod + AES-256-GCM | PASS (PG) |
| `/api/passwords`, `/[id]`, `/health` | GET, POST, PATCH, DELETE | Active session | Zod + AES-256-GCM + health scoring | PASS (PG) |
| `/api/env-configs`, `/[id]` | GET, POST, PATCH, DELETE | Active session | Zod + AES-256-GCM | PASS (PG) |
| `/api/hardware`, `/[id]` | GET, POST, PATCH, DELETE | Active session | Zod | PASS (PG) |
| `/api/licenses`, `/[id]` | GET, POST, PATCH, DELETE | Active session | Zod + AES-256-GCM | PASS (PG) |
| `/api/ssh-vpn`, `/[id]` | GET, POST, PATCH, DELETE | Active session | Zod + AES-256-GCM | PASS (PG) |
| `/api/incidents`, `/[id]` | GET, POST, PATCH, DELETE | Active session | Zod | PASS (PG) |
| `/api/runbooks`, `/[id]` | GET, POST, PATCH, DELETE | Active session | Zod | PASS (PG) |
| `/api/dependencies`, `/[id]` | GET, POST, DELETE | Active session | Zod | PASS (PG) |
| `/api/data-entries`, `/[id]` | GET, POST, PATCH, DELETE | Active session | Zod + AES-256-GCM | PASS (PG) |

## Error Handling
- Production API routes return sanitized JSON error messages without stack traces, SQL queries, or internal file paths.
- Python worker (`src/db/worker.py`) catches exceptions and returns only `sqlstate` or exception class name; `src/db/postgres.ts` maps errors to generic `"Database operation failed"`.
