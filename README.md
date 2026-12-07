# DevVault

Development build for Windows. See DEVELOPMENT_STATUS.md for verified scope.

See docs/user-guide.md for daily workflows and troubleshooting. TEST_REPORT.md records the environments and checks used during development.

## Database setup

Run the following in a private interactive terminal with a PostgreSQL cluster administrator login. The script creates two databases and prompts for two new application passwords. It refuses to reuse existing names. PostgreSQL runs CREATE DATABASE outside a transaction. Inspect partial provisioning manually after an interruption.

```powershell
psql -X -h 127.0.0.1 -U postgres -W -d postgres -f scripts/provision.sql
```

Copy .env.example to .env and set the development application password. Keep real credentials out of chat and Git. The API expects a loopback PostgreSQL address.

For a fresh installation run scripts/provision-migrator.sql once with the same psql options. This creates the migration login. Existing installations with that login can run setup directly.

## Windows startup

With the databases and migrator provisioned, run setup.bat from the project folder. A clean workstation needs the Python launcher, Node.js with npm and PostgreSQL client tools. Setup installs the locked dependencies, compiles the frontend and migrates test before development. Enter the migration role password at its private prompt.

Run start.bat and open http://127.0.0.1:8765. With no .env configured the server prompts for the runtime password. Keep this window open. Run stop.bat to request shutdown of this workspace's DevVault server. Startup requires a migrated database and a built frontend. If the port is occupied, close the conflicting service separately.

See docs/architecture.md for the schema and threat model.

## Owner enrollment

Run .venv\Scripts\python.exe scripts\enroll.py in a private interactive terminal under the Windows account that will run DevVault. Scan the QR code, confirm the first authenticator code and store the single-use recovery codes offline. The website accepts sign-in after enrollment. MFA seeds are protected by Windows DPAPI for the enrolling user. The login password and vault master passphrase are separate.

## Security scope

Ordinary metadata will be readable by privileged PostgreSQL and OS users. Enable OS disk encryption. Use synthetic secrets until release tests and independent security review pass.

## Backup and recovery

Run `backup.bat` to create an encrypted PostgreSQL dump in your Windows profile's DevVault Backups folder. It includes attachment content and encrypted vault records. Keep the backup passphrase offline. Use `backup.bat --inspect "C:\path\archive.dvb"` to verify the archive and inspect its manifest.

Stop DevVault, then run `restore.bat "C:\path\archive.dvb"`. Check the database name and timestamp before confirming. Restore uses the archive's original database name, saves a verified pre-restore backup, checks the schema revision and restores runtime permissions in the same transaction. The current build expects matching revisions. Test recovery with synthetic data first. Current archives encrypt and verify the dump in 1 MiB blocks. Restoring a legacy v1 archive requires sufficient RAM for that dump.

On a replacement Windows account, recovery requires the database roles, backup passphrase, login password, an unused MFA recovery code and the vault master passphrase or a valid offline vault key. The original TOTP seed is tied to Windows DPAPI. Enroll a replacement factor after recovery. Generating another offline vault key supersedes the previous one. Rotating the vault encryption key invalidates the offline key; issue a new one afterward.

For optional scheduled backups, run `.venv\Scripts\python.exe scripts\scheduled_backup.py configure --time 19:00 --retain 14` under the Windows user that will run them. Task Scheduler must be available and that user must be logged in. Configuration secrets use that user's DPAPI protection. The `remove` action unregisters this checkout's task and removes its protected configuration.

## Repository inventory

Run `.venv\Scripts\python.exe scripts\scan_repository.py "D:\path\to\repository"` to preview local manifest declarations and lockfile resolutions. The scanner skips reparse points, hidden folders and dependency folders and limits input size and traversal depth. Inspect the returned partial flag. The snapshot review in Technical assets can fetch public GitHub repository metadata or use a linked fine-grained token in an unlocked vault.


## Connection tests and reminders

To authorize a PostgreSQL connection test, list its exact host, port, database and username in .runtime/database-targets.json. Use a JSON array of objects with those four keys. Link the database asset to its password entry, unlock the vault, then select the saved target in Technical assets. Remote connections require hostname-verifiable TLS and a publicly routable pinned address. The local exception is an explicitly allowlisted 127.0.0.1 PostgreSQL target. The probe uses a read-only transaction and executes SELECT 1.

Dashboard reminders cover open work, credential rotation, domain and SSL expiry, subscription renewal and scheduled database backups recorded in the catalog. Enable browser notifications in Security and save preferences to receive a generic local notification on opening the dashboard. Browser notifications require an open application. Scheduled database backups use Windows Task Scheduler separately.

