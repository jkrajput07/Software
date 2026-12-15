# Eagle Eye — Environment Variable Reference

| Variable | Purpose | Required | Safe Default | Local | Docker | Cloud (Render) | Validation Behavior |
| :--- | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| `DATABASE_URL` | PostgreSQL connection string (`postgresql://...`) | Required in Cloud/Docker | None | Optional (uses `PG*`) | Required | Required (`sync: false`) | Python worker exits with error if neither `DATABASE_URL` nor `PGHOST`+`PGDATABASE` is set. |
| `PGHOST` | Local PostgreSQL host | Required if no `DATABASE_URL` | None | `127.0.0.1` | Not used | Not used | Checked by `scripts/local.mjs` and `src/db/worker.py`. |
| `PGPORT` | Local PostgreSQL port | Optional | `5432` | `55438` | Not used | Not used | Passed to `psycopg.connect()`. |
| `PGDATABASE` | Local PostgreSQL database name | Required if no `DATABASE_URL` | None | `opsvault` | Not used | Not used | Checked by `scripts/local.mjs` and `src/db/worker.py`. |
| `PGUSER` | Local PostgreSQL username | Optional | OS user | `opsvault` | Not used | Not used | Passed to `psycopg.connect()`. |
| `PGPASSWORD` | Local PostgreSQL password | Optional | None | Random local password | Not used | Not used | Passed to `psycopg.connect()`; never logged. |
| `VAULT_PYTHON` | Path to Python 3 interpreter with `psycopg` | Optional | `python` | pgAdmin Python path | `/usr/bin/python3` | `/usr/bin/python3` | Used by `src/db/postgres.ts` to spawn `src/db/worker.py`. |
| `OPSVAULT_HTTPS` | Enables `Secure` cookies, HSTS, and cloud host mode | Recommended in Cloud | `false` | `false` | `true` | `true` | Evaluated via `=== "true"` in `session.ts`, `middleware.ts`, `next.config.ts`. |
| `OPSVAULT_ALLOW_PRIVATE_HEALTH_PING` | Opt-in to allow Health Ping against RFC1918/loopback IPs | Optional | `false` | Optional | Optional | `false` (Recommended) | Evaluated via `=== "true"` in `src/lib/health-ping.ts`. |
| `PORT` | HTTP server listening port | Optional | `3100` | `3100` | `3100` | Set by Render | Used in `Dockerfile` `CMD`. |
| `NODE_ENV` | Node runtime environment | Auto | `production` | `production` | `production` | `production` | Controls `.next-prod` `distDir`, CSP (`unsafe-eval` removed in prod), and cookie name. |
| `NEXT_TELEMETRY_DISABLED` | Disables Next.js telemetry | Optional | `1` | `1` | `1` | `1` | Disables outbound telemetry. |
| `RENDER` | Set automatically by Render platform | Auto (Render) | Unset | Unset | Unset | `true` | Enables cloud host mode in `src/middleware.ts`. |
| `VAULT_PG_TEST` | Enables isolated test schema (`vault_integration`) | Test only | Unset | Unset | Unset | Unset | Restricted to `opsvault_test` DB in `src/db/worker.py`. |

## Secret Hygiene Verification
- `.env.example`: Contains placeholders only (`replace_with_a_random_local_password`, `ep-example.neon.tech`).
- `.gitignore`: Excludes `.env`, `.env.local`, `.env.*.local`, `*.enc`, `/data/`.
- `.dockerignore`: Excludes `.env.local`, `data`, `.git`, `node_modules`.
- `NEXT_PUBLIC_*`: Zero sensitive variables prefixed with `NEXT_PUBLIC_`.
