
CREATE TABLE IF NOT EXISTS vault_config (
  id BIGINT PRIMARY KEY NOT NULL,
  workspace_name TEXT NOT NULL DEFAULT 'Eagle Eye',
  password_hash TEXT NOT NULL,
  kdf_salt TEXT NOT NULL,
  kdf_params TEXT NOT NULL,
  wrapped_dek TEXT NOT NULL,
  totp_secret_enc TEXT NOT NULL,
  totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  totp_verified_at BIGINT,
  last_totp_step BIGINT,
  auto_lock_minutes BIGINT NOT NULL DEFAULT 15,
  setup_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS recovery_codes (
  id TEXT PRIMARY KEY NOT NULL,
  code_hash TEXT NOT NULL,
  used_at BIGINT,
  created_at BIGINT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS recovery_codes_hash_uidx ON recovery_codes (code_hash);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_mfa',
  last_activity_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  locked_at BIGINT,
  user_agent TEXT,
  created_at BIGINT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_hash_uidx ON sessions (token_hash);
CREATE INDEX IF NOT EXISTS sessions_status_idx ON sessions (status);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  event_type TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'operator',
  details TEXT,
  created_at BIGINT NOT NULL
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
  ssl_expires_at BIGINT,
  domain_expires_at BIGINT,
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
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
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
  seats_total BIGINT NOT NULL DEFAULT 1,
  seats_used BIGINT NOT NULL DEFAULT 0,
  cost_cents BIGINT,
  billing_cycle TEXT,
  renewal_date BIGINT,
  assigned_to TEXT,
  license_key_enc TEXT,
  server_details_enc TEXT,
  db_config_enc TEXT,
  apis_config_enc TEXT,
  mail_config_enc TEXT,
  github_secrets_enc TEXT,
  notes_enc TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS software_name_idx ON software (name);
CREATE INDEX IF NOT EXISTS software_status_idx ON software (status);
CREATE INDEX IF NOT EXISTS software_vendor_idx ON software (vendor);

CREATE TABLE IF NOT EXISTS data_entries (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  entry_type TEXT NOT NULL DEFAULT 'custom',
  website_id TEXT REFERENCES websites(id) ON DELETE SET NULL,
  website_name TEXT,
  entry_category TEXT NOT NULL DEFAULT 'investors_data',
  custom_category TEXT,
  record_count BIGINT NOT NULL DEFAULT 0,
  entry_date BIGINT NOT NULL DEFAULT 0,
  tracking_status TEXT NOT NULL DEFAULT 'completed',
  category TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  summary TEXT,
  payload_enc TEXT,
  is_confidential BOOLEAN NOT NULL DEFAULT TRUE,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS data_entries_title_idx ON data_entries (title);
CREATE INDEX IF NOT EXISTS data_entries_type_idx ON data_entries (entry_type);
CREATE INDEX IF NOT EXISTS data_entries_status_idx ON data_entries (status);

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
  last_rotated_at BIGINT,
  expires_at BIGINT,
  favorite BOOLEAN NOT NULL DEFAULT FALSE,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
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
  is_encrypted BOOLEAN NOT NULL DEFAULT FALSE,
  value_plain TEXT,
  value_enc TEXT,
  sort_order BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS custom_fields_entity_idx ON custom_fields (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS env_configs (
  id TEXT PRIMARY KEY NOT NULL,
  entity_type TEXT NOT NULL DEFAULT 'standalone',
  entity_id TEXT,
  entity_name TEXT,
  filename TEXT NOT NULL,
  file_format TEXT NOT NULL DEFAULT 'env',
  environment TEXT NOT NULL DEFAULT 'production',
  version BIGINT NOT NULL DEFAULT 1,
  is_latest BOOLEAN NOT NULL DEFAULT TRUE,
  content_enc TEXT NOT NULL,
  notes TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS env_configs_entity_idx ON env_configs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS env_configs_filename_idx ON env_configs (filename);
CREATE INDEX IF NOT EXISTS env_configs_latest_idx ON env_configs (is_latest);

CREATE TABLE IF NOT EXISTS incident_logs (
  id TEXT PRIMARY KEY NOT NULL,
  entity_type TEXT NOT NULL DEFAULT 'global',
  entity_id TEXT,
  entity_name TEXT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'maintenance',
  severity TEXT NOT NULL DEFAULT 'info',
  status TEXT NOT NULL DEFAULT 'resolved',
  occurred_at BIGINT NOT NULL,
  resolved_at BIGINT,
  notes TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS incident_logs_entity_idx ON incident_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS incident_logs_occurred_idx ON incident_logs (occurred_at);
CREATE INDEX IF NOT EXISTS incident_logs_severity_idx ON incident_logs (severity);
CREATE INDEX IF NOT EXISTS incident_logs_category_idx ON incident_logs (category);

CREATE TABLE IF NOT EXISTS runbooks (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'recovery',
  severity TEXT NOT NULL DEFAULT 'routine',
  summary TEXT,
  steps_markdown TEXT NOT NULL DEFAULT '',
  commands_json TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  website_id TEXT REFERENCES websites(id) ON DELETE SET NULL,
  software_id TEXT REFERENCES software(id) ON DELETE SET NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS runbooks_title_idx ON runbooks (title);
CREATE INDEX IF NOT EXISTS runbooks_category_idx ON runbooks (category);
CREATE INDEX IF NOT EXISTS runbooks_severity_idx ON runbooks (severity);

CREATE TABLE IF NOT EXISTS ssh_vpn_profiles (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  profile_type TEXT NOT NULL DEFAULT 'ssh',
  host TEXT NOT NULL,
  port BIGINT NOT NULL DEFAULT 22,
  username_enc TEXT,
  auth_type TEXT NOT NULL DEFAULT 'key',
  private_key_enc TEXT,
  passphrase_enc TEXT,
  vpn_config_enc TEXT,
  jump_host TEXT,
  notes_enc TEXT,
  website_id TEXT REFERENCES websites(id) ON DELETE SET NULL,
  software_id TEXT REFERENCES software(id) ON DELETE SET NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ssh_vpn_profiles_name_idx ON ssh_vpn_profiles (name);
CREATE INDEX IF NOT EXISTS ssh_vpn_profiles_type_idx ON ssh_vpn_profiles (profile_type);

CREATE TABLE IF NOT EXISTS licenses (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  vendor TEXT,
  license_key_enc TEXT,
  seats_total BIGINT NOT NULL DEFAULT 1,
  seats_used BIGINT NOT NULL DEFAULT 0,
  cost_cents BIGINT,
  billing_cycle TEXT NOT NULL DEFAULT 'annual',
  expires_at BIGINT,
  status TEXT NOT NULL DEFAULT 'active',
  software_id TEXT REFERENCES software(id) ON DELETE SET NULL,
  notes_enc TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS licenses_name_idx ON licenses (name);
CREATE INDEX IF NOT EXISTS licenses_status_idx ON licenses (status);
CREATE INDEX IF NOT EXISTS licenses_expires_idx ON licenses (expires_at);

CREATE TABLE IF NOT EXISTS hardware_assets (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  asset_tag TEXT,
  asset_type TEXT NOT NULL DEFAULT 'server',
  serial_number TEXT,
  manufacturer TEXT,
  model TEXT,
  ip_address TEXT,
  location TEXT,
  assigned_to TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  warranty_expires_at BIGINT,
  specs_json TEXT,
  notes_enc TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS hardware_assets_name_idx ON hardware_assets (name);
CREATE INDEX IF NOT EXISTS hardware_assets_type_idx ON hardware_assets (asset_type);
CREATE INDEX IF NOT EXISTS hardware_assets_status_idx ON hardware_assets (status);

CREATE TABLE IF NOT EXISTS dependencies (
  id TEXT PRIMARY KEY NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  dependency_type TEXT NOT NULL DEFAULT 'other',
  criticality TEXT NOT NULL DEFAULT 'medium',
  notes TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS dependencies_source_idx ON dependencies (source_type, source_id);
CREATE INDEX IF NOT EXISTS dependencies_target_idx ON dependencies (target_type, target_id);
CREATE UNIQUE INDEX IF NOT EXISTS config_version_uq
 ON env_configs(entity_type, entity_id, filename, environment, version) NULLS NOT DISTINCT;
CREATE UNIQUE INDEX IF NOT EXISTS config_latest_uq
 ON env_configs(entity_type, entity_id, filename, environment) NULLS NOT DISTINCT WHERE is_latest;
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS software_recent_idx ON software(updated_at DESC);
CREATE INDEX IF NOT EXISTS websites_recent_idx ON websites(updated_at DESC);
CREATE INDEX IF NOT EXISTS passwords_recent_idx ON passwords(updated_at DESC);
