export const SCHEMA_BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS vault_config (
  id INTEGER PRIMARY KEY NOT NULL,
  workspace_name TEXT NOT NULL DEFAULT 'OpsVault Control Center',
  password_hash TEXT NOT NULL,
  kdf_salt TEXT NOT NULL,
  kdf_params TEXT NOT NULL,
  wrapped_dek TEXT NOT NULL,
  totp_secret_enc TEXT NOT NULL,
  totp_enabled INTEGER NOT NULL DEFAULT 0,
  totp_verified_at INTEGER,
  last_totp_step INTEGER,
  auto_lock_minutes INTEGER NOT NULL DEFAULT 15,
  setup_completed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS recovery_codes (
  id TEXT PRIMARY KEY NOT NULL,
  code_hash TEXT NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS recovery_codes_hash_uidx ON recovery_codes (code_hash);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_mfa',
  last_activity_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  locked_at INTEGER,
  user_agent TEXT,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_hash_uidx ON sessions (token_hash);
CREATE INDEX IF NOT EXISTS sessions_status_idx ON sessions (status);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  event_type TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'operator',
  details TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs (created_at);
CREATE INDEX IF NOT EXISTS audit_logs_event_type_idx ON audit_logs (event_type);

CREATE TABLE IF NOT EXISTS websites (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  environment TEXT NOT NULL DEFAULT 'production',
  status TEXT NOT NULL DEFAULT 'live',
  tech_stack TEXT,
  primary_email TEXT,
  category TEXT,
  hosting_provider TEXT,
  registrar TEXT,
  ssl_expires_at INTEGER,
  domain_expires_at INTEGER,
  admin_url TEXT,
  cloudflare_tunnel_id TEXT,
  github_visibility TEXT NOT NULL DEFAULT 'none',
  github_repo TEXT,
  github_branch TEXT,
  admin_creds_enc TEXT,
  db_config_enc TEXT,
  cpanel_config_enc TEXT,
  mail_config_enc TEXT,
  cloudflare_config_enc TEXT,
  github_secrets_enc TEXT,
  notes_enc TEXT,
  api_key_enc TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS websites_name_idx ON websites (name);
CREATE INDEX IF NOT EXISTS websites_status_idx ON websites (status);
CREATE INDEX IF NOT EXISTS websites_env_idx ON websites (environment);
CREATE INDEX IF NOT EXISTS websites_domain_exp_idx ON websites (domain_expires_at);
CREATE INDEX IF NOT EXISTS websites_ssl_exp_idx ON websites (ssl_expires_at);

CREATE TABLE IF NOT EXISTS software (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  vendor TEXT,
  version TEXT,
  category TEXT,
  hosting TEXT NOT NULL DEFAULT 'live',
  domain TEXT,
  tech_stack TEXT,
  server_ip TEXT,
  server_os TEXT,
  server_specs TEXT,
  server_health_status TEXT NOT NULL DEFAULT 'healthy',
  server_health_notes TEXT,
  build_command TEXT,
  github_visibility TEXT NOT NULL DEFAULT 'none',
  github_repo TEXT,
  github_branch TEXT,
  license_type TEXT NOT NULL DEFAULT 'subscription',
  status TEXT NOT NULL DEFAULT 'active',
  seats_total INTEGER NOT NULL DEFAULT 1,
  seats_used INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER,
  billing_cycle TEXT,
  renewal_date INTEGER,
  assigned_to TEXT,
  license_key_enc TEXT,
  server_details_enc TEXT,
  db_config_enc TEXT,
  apis_config_enc TEXT,
  mail_config_enc TEXT,
  github_secrets_enc TEXT,
  notes_enc TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS software_name_idx ON software (name);
CREATE INDEX IF NOT EXISTS software_status_idx ON software (status);
CREATE INDEX IF NOT EXISTS software_vendor_idx ON software (vendor);
CREATE INDEX IF NOT EXISTS software_hosting_idx ON software (hosting);
CREATE INDEX IF NOT EXISTS software_health_idx ON software (server_health_status);

CREATE TABLE IF NOT EXISTS data_entries (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  entry_type TEXT NOT NULL DEFAULT 'custom',
  website_id TEXT REFERENCES websites(id) ON DELETE SET NULL,
  website_name TEXT,
  entry_category TEXT NOT NULL DEFAULT 'investors_data',
  custom_category TEXT,
  record_count INTEGER NOT NULL DEFAULT 0,
  entry_date INTEGER NOT NULL DEFAULT 0,
  tracking_status TEXT NOT NULL DEFAULT 'completed',
  category TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  summary TEXT,
  payload_enc TEXT,
  is_confidential INTEGER NOT NULL DEFAULT 1,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS data_entries_title_idx ON data_entries (title);
CREATE INDEX IF NOT EXISTS data_entries_type_idx ON data_entries (entry_type);
CREATE INDEX IF NOT EXISTS data_entries_status_idx ON data_entries (status);
CREATE INDEX IF NOT EXISTS data_entries_website_idx ON data_entries (website_id);
CREATE INDEX IF NOT EXISTS data_entries_category_idx ON data_entries (entry_category);
CREATE INDEX IF NOT EXISTS data_entries_date_idx ON data_entries (entry_date);

CREATE TABLE IF NOT EXISTS passwords (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'login',
  url TEXT,
  username_enc TEXT,
  secret_enc TEXT NOT NULL,
  totp_seed_enc TEXT,
  notes_enc TEXT,
  website_id TEXT REFERENCES websites(id) ON DELETE SET NULL,
  software_id TEXT REFERENCES software(id) ON DELETE SET NULL,
  last_rotated_at INTEGER,
  expires_at INTEGER,
  favorite INTEGER NOT NULL DEFAULT 0,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS passwords_title_idx ON passwords (title);
CREATE INDEX IF NOT EXISTS passwords_category_idx ON passwords (category);
CREATE INDEX IF NOT EXISTS passwords_website_idx ON passwords (website_id);
CREATE INDEX IF NOT EXISTS passwords_software_idx ON passwords (software_id);

CREATE TABLE IF NOT EXISTS custom_fields (
  id TEXT PRIMARY KEY NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  field_name TEXT NOT NULL,
  field_type TEXT NOT NULL DEFAULT 'text',
  is_encrypted INTEGER NOT NULL DEFAULT 0,
  value_plain TEXT,
  value_enc TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS custom_fields_entity_idx ON custom_fields (entity_type, entity_id);
`;
