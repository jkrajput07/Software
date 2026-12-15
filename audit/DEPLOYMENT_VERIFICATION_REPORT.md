# Eagle Eye — Deployment Verification Report

## 1. Local Deployment (`npm run local` / `scripts/local.mjs`)
- **Static & Runtime Verification:** `scripts/local.mjs` validates `PGHOST=127.0.0.1`, `PGDATABASE=opsvault`, checks `.next-prod/BUILD_ID`, auto-starts `data/pg18` if stopped, verifies schema via `psql`, launches `next start -H 127.0.0.1 -p 3100`, and stops `pg18` on exit.
- **Production Build:** `npm run build` PASSED cleanly (`.next-prod` generated, 0 TypeScript/Next.js errors).

## 2. Docker Production Environment (`Dockerfile`, `.dockerignore`)
- **Static Audit & Fixes:**
  - Multi-stage `node:22-slim` build (`builder` -> `runner`).
  - Installs `python3`, `python3-pip`, `ca-certificates`, and `psycopg[binary]`.
  - Fixed `DEFECT-007`: Added `--chown=node:node` and `USER node` so container runs as non-root.
  - `.dockerignore` excludes `node_modules`, `.next`, `.next-prod`, `.git`, `data`, `.env.local`, `*.log`.
  - Startup `CMD` runs `npx tsx src/db/migrate.ts && npx next start -H 0.0.0.0 -p ${PORT:-3100}`.
- **Runtime Container Build/Start:** **BLOCKED** — Docker Desktop daemon is not running in this environment (`open //./pipe/docker_engine: The system cannot find the file specified`).

## 3. Render Cloud Deployment (`render.yaml`)
- **Static Audit & Fixes:**
  - Fixed `DEFECT-001` (P0 BLOCKER): `src/middleware.ts` now allows cloud `Host` headers when `OPSVAULT_HTTPS=true` or `RENDER=true`.
  - Fixed `DEFECT-006`: Added HSTS header when `OPSVAULT_HTTPS=true`.
  - Fixed `DEFECT-008`: Added `healthCheckPath: /api/auth/status` to `render.yaml`.
  - Python worker is spawned on-demand by Next.js (`src/db/postgres.ts`) inside the same container — no separate background worker service is required for database operations.
  - **Free-Tier Limitation Note:** Render Free web services spin down after 15 minutes of inactivity. Spin-down clears in-memory session DEKs (requiring operator re-login), which is safe and preserves all PostgreSQL data.
- **Cloud Staging Runtime Smoke Test:** **NOT VERIFIED** — No cloud staging credentials/approval provided.
