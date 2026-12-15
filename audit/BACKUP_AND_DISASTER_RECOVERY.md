# Eagle Eye — Backup & Disaster Recovery Guide

## Architecture
- **Format:** `opsvault-postgres-v2` (JSON envelope containing `format`, `exportedAt`, and `payload`).
- **Encryption:** AES-256-GCM using the vault's 256-bit Data Encryption Key (DEK) with AAD `"opsvault-postgres-v2"`.
- **Scope:** Exports all application tables (`vault_config`, `recovery_codes`, `audit_logs`, `websites`, `website_custom_fields`, `software`, `software_custom_fields`, `data_entries`, `passwords`, `env_configs`, `incident_logs`, `runbooks`, `dependencies`, `ssh_vpn_profiles`, `licenses`, `hardware_assets`). Ephemeral `sessions` are intentionally excluded.
- **Atomicity:** Restore runs inside a PostgreSQL `REPEATABLE READ` transaction with `ACCESS EXCLUSIVE` table locks and full snapshot verification (`if snapshot(db) != data: raise ValueError("Verification failed")`). Any failure rolls back cleanly.
- **Post-Restore Security:** `POST /api/backup/restore` immediately calls `clearAllInMemoryKeys()`, forcing re-authentication.

## Master Password Rotation Compatibility
- Because the DEK is wrapped (not regenerated) when changing the Master Password, backups exported before or after a Master Password change remain decryptable by the same vault DEK.

## Verified Test Results
- `tests/addon-phase-c.test.ts`: Exported encrypted `.enc` backup, verified zero plaintext secrets in payload, restored into PostgreSQL, verified full record integrity.
- `tests/postgres.test.ts`: Verified rollback on failed restore and verified legacy v1 SQLite encrypted backup restore into PostgreSQL.

## Limitations & RPO/RTO
- **RPO (Data Loss Window):** Depends on manual/scheduled backup export cadence (or cloud PostgreSQL PITR on Neon/Supabase/Render).
- **RTO (Recovery Time):** < 2 minutes for typical self-hosted datasets (< 10,000 records).
- **Key Dependency:** Restoring a backup into a brand-new vault requires the same DEK (i.e. restoring into the same vault or importing via `worker.py` `import` mode). Store offline recovery codes and master password separately from `.enc` backups.
