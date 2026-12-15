# Eagle Eye — Production Deployment Checklist

## Pre-Deployment
- [x] `npx tsc --noEmit` passes with 0 errors
- [x] `npm run test:pg` passes 100% against isolated PostgreSQL test DB
- [x] `npm run build` succeeds cleanly (`.next-prod`)
- [x] `src/middleware.ts` allows cloud `Host` when `OPSVAULT_HTTPS=true` or `RENDER=true`
- [x] `src/app/api/auth/setup/verify-totp/route.ts` enforces mandatory TOTP (no `skipTotp`)
- [x] `src/lib/health-ping.ts` enforces SSRF protection against loopback/private/metadata IPs
- [x] `Dockerfile` runs as non-root `node` user
- [x] `render.yaml` includes `healthCheckPath: /api/auth/status`
- [ ] Run `docker build` and container smoke test on a host with Docker Desktop/Engine running
- [ ] Verify staging deployment on Render + Neon/Supabase PostgreSQL with `sslmode=require`

## Required Production Environment Variables
- `DATABASE_URL`: PostgreSQL URI with `?sslmode=require`
- `OPSVAULT_HTTPS=true`
- `VAULT_PYTHON=/usr/bin/python3`
- `NEXT_TELEMETRY_DISABLED=1`

## Post-Deployment Smoke Verification
1. `GET https://<host>/api/auth/status` returns `200` (`state: "uninitialized"` on fresh DB).
2. Complete `/setup` wizard with strong Master Password (>= 10 chars) + TOTP authenticator app; store 10 recovery codes offline.
3. Verify `Set-Cookie` includes `HttpOnly; SameSite=Strict; Secure`.
4. Verify response headers include `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy`, and `Cache-Control: private, no-store` on `/api/*`.
5. Export an encrypted `.enc` backup from Dashboard and store it securely.
