# Eagle Eye | Local operations workspace

## Start on this Windows machine

From PowerShell in D:\Software_Manager run the following after a reboot.

~~~powershell
npm.cmd run local
~~~

Open [Eagle Eye](http://127.0.0.1:3100/login). Use your existing vault password and authenticator if enabled. The migration discards live sessions. Keep the terminal open. Ctrl+C stops the web process. PostgreSQL runs separately. To stop only the dedicated cluster after stopping the web application, run `pg_ctl -D data/pg18 stop -m fast`. Never delete a lock file to force startup.

The launcher uses the existing local database or starts data/pg18 on loopback port 55438, checks access to vault_config and starts the built Next.js server on 3100. No Windows service or automatic startup was installed. A separate Next development server uses port 3000 and .next. Avoid running that server against the live database. Development and production cookies are distinct. The production build uses .next-prod.

## Dependencies and installation

Tested with Windows, Node 26.2, npm, PostgreSQL 18.4, pgAdmin's Python with psycopg 3.3.4 and the versions in package-lock.json. Use Node 24 or later with node:sqlite support. Put PostgreSQL bin on PATH. The alternative to bundled Python is a dedicated Python 3.12 environment with `python -m pip install "psycopg[binary]==3.3.4"`. Point VAULT_PYTHON at its python.exe. Test with `& 'path\to\python.exe' -I -c "import psycopg; print(psycopg.__version__)"`.

On a fresh system, provision a loopback-only PostgreSQL 18 server using SCRAM authentication. As the database administrator create an ordinary login, set a random password interactively and create two databases in psql.

~~~sql
CREATE ROLE opsvault LOGIN;
\password opsvault
CREATE DATABASE opsvault OWNER opsvault;
CREATE DATABASE opsvault_test OWNER opsvault;
~~~

Copy .env.example to .env.local on a new installation only. Set PGPORT to the actual port, PGUSER and PGPASSWORD to the dedicated login and VAULT_PYTHON to the absolute interpreter path. Keep PGHOST at 127.0.0.1 and PGDATABASE at opsvault. The launcher starts an existing data/pg18 cluster only for port 55438. Start other PostgreSQL servers separately. For local HTTP leave OPSVAULT_HTTPS unset.

~~~powershell
npm.cmd ci
npm.cmd run db:migrate
npm.cmd run test:pg
npm.cmd run build
npm.cmd run local
~~~

The initial package installation needs npm registry access or a populated cache. This workstation already has node_modules. Do not run npm ci offline on the working copy since it replaces that directory. Rebuild after code changes with the production app stopped.

## Data migration and recovery

The current installation has already imported data/vault.db. Keep the original database and any WAL files together. There is no ongoing synchronization. Before a new cutover, stop all writers and take a consistent SQLite backup. On an empty target run the following once before starting the web app.

~~~powershell
npm.cmd run db:migrate -- data/vault.db
~~~

The importer reads the current SQLite schema in one read-only transaction, converts six integer flags to booleans and preserves epoch milliseconds in BIGINTs. It excludes sessions, locks all destination tables, refuses occupied destinations and compares the entire imported snapshot before commit. Missing legacy columns or tables can require an upgrade with the old app first. A failed import rolls back. For rollback stop the new app, retain the PostgreSQL database and restart the previous release against the untouched source. Later PostgreSQL edits are absent from the original file.

Use Dashboard > Export .enc Backup before a restore. Keep encrypted copies off the machine. The restore dialog replaces the vault, clears sessions and requires signing in again. It supports v2 PostgreSQL snapshots and compatible v1 SQLite backups encrypted under this vault's key. A legacy restore briefly uses a temporary SQLite file. The web restore limit is 64 MiB. Export and restore buffer the snapshot in memory. These encrypted exports depend on the original vault key. For disaster recovery also keep protected PostgreSQL dumps, the master password and recovery codes separately. Test restores into an isolated database. Never point a test runner at production.

## Architecture and operating limits

- Next.js App Router and Drizzle pg-core use src/db/runtime.ts. A local Python worker uses psycopg with bound parameters over private process pipes. No additional HTTP listener is involved. The worker serializes requests per connection, limits pending work to 256, and reconnects on a subsequent request after an exit. Database errors are logged by code. Database statement and lock timeouts are 30 and 5 seconds.
- src/db/postgres.sql is the installation DDL. db:migrate reruns idempotent DDL. Review explicit ALTER migrations before existing-column changes. The legacy drizzle directory is historical. db:generate writes proposed PostgreSQL migrations separately and does not apply them.
- This is a single-workspace, single-process local deployment. Session keys and login throttling live in memory. Restarting requires reauthentication. Do not expose the server to a LAN, use multiple replicas, or grant untrusted users write access to this project. Health checks contact configured hosts, including LAN hosts.
- Secrets are field encrypted. Registry metadata and audit data are readable to the database role. Protect the entire working directory, disk and backups. .env.local holds the app password. data/init.pw holds the dedicated vaultadmin bootstrap credential on this machine. They are excluded from Git. Keep them private and rotate them when transferring ownership. The existing system PostgreSQL service is independent.
- Use npm.cmd run typecheck, npm.cmd test for isolated compatibility tests, and npm.cmd run test:pg for the full suite. The latter recreates only the vault_integration schema in opsvault_test before each case. Do not run two suites against the same test database concurrently.
- If startup fails, check pg_isready -h 127.0.0.1 -p 55438, the PostgreSQL bin path, data/server.log, the Python package and available ports. A 401 on a protected API before login is expected. If a write times out, check the record before retrying.
