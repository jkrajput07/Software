import {
  pgTable,
  text,
  bigint, customType,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const flag = customType<{ data: boolean; driverData: boolean }>({
  dataType: () => "boolean",
  fromDriver: value => Boolean(value),
});

export const vaultConfig = pgTable("vault_config", {
  id: bigint("id", { mode: "number" }).primaryKey(),
  workspaceName: text("workspace_name").notNull().default("Eagle Eye"),
  passwordHash: text("password_hash").notNull(),
  kdfSalt: text("kdf_salt").notNull(),
  kdfParams: text("kdf_params").notNull(),
  wrappedDek: text("wrapped_dek").notNull(),
  totpSecretEnc: text("totp_secret_enc").notNull(),
  totpEnabled: flag("totp_enabled").notNull().default(false),
  totpVerifiedAt: bigint("totp_verified_at", { mode: "number" }),
  lastTotpStep: bigint("last_totp_step", { mode: "number" }),
  autoLockMinutes: bigint("auto_lock_minutes", { mode: "number" }).notNull().default(15),
  setupCompleted: flag("setup_completed").notNull().default(false),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export const recoveryCodes = pgTable(
  "recovery_codes",
  {
    id: text("id").primaryKey(),
    codeHash: text("code_hash").notNull(),
    usedAt: bigint("used_at", { mode: "number" }),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [uniqueIndex("recovery_codes_hash_uidx").on(table.codeHash)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull(),
    status: text("status", {
      enum: ["pending_mfa", "active", "locked", "revoked"],
    })
      .notNull()
      .default("pending_mfa"),
    lastActivityAt: bigint("last_activity_at", { mode: "number" }).notNull(),
    expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
    lockedAt: bigint("locked_at", { mode: "number" }),
    userAgent: text("user_agent"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_uidx").on(table.tokenHash),
    index("sessions_status_idx").on(table.status),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    eventType: text("event_type").notNull(),
    actor: text("actor").notNull().default("operator"),
    details: text("details"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("audit_logs_created_at_idx").on(table.createdAt),
    index("audit_logs_event_type_idx").on(table.eventType),
  ],
);

export const websites = pgTable(
  "websites",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    url: text("url").notNull(),
    environment: text("environment", {
      enum: ["production", "staging", "development", "internal"],
    })
      .notNull()
      .default("production"),
    status: text("status", {
      enum: ["live", "localhost", "staging"],
    })
      .notNull()
      .default("live"),
    techStack: text("tech_stack"),
    primaryEmail: text("primary_email"),
    category: text("category"),
    hostingProvider: text("hosting_provider"),
    registrar: text("registrar"),
    sslExpiresAt: bigint("ssl_expires_at", { mode: "number" }),
    domainExpiresAt: bigint("domain_expires_at", { mode: "number" }),
    adminUrl: text("admin_url"),
    cloudflareTunnelId: text("cloudflare_tunnel_id"),
    githubVisibility: text("github_visibility", {
      enum: ["public", "private", "none"],
    })
      .notNull()
      .default("none"),
    githubRepo: text("github_repo"),
    githubBranch: text("github_branch"),
    adminCredsEnc: text("admin_creds_enc"),
    dbConfigEnc: text("db_config_enc"),
    cpanelConfigEnc: text("cpanel_config_enc"),
    mailConfigEnc: text("mail_config_enc"),
    cloudflareConfigEnc: text("cloudflare_config_enc"),
    githubSecretsEnc: text("github_secrets_enc"),
    notesEnc: text("notes_enc"),
    apiKeyEnc: text("api_key_enc"),
    tags: text("tags").notNull().default("[]"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("websites_name_idx").on(table.name),
    index("websites_status_idx").on(table.status),
    index("websites_env_idx").on(table.environment),
    index("websites_domain_exp_idx").on(table.domainExpiresAt),
    index("websites_ssl_exp_idx").on(table.sslExpiresAt),
  ],
);

export const software = pgTable(
  "software",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    vendor: text("vendor"),
    version: text("version"),
    category: text("category"),
    hosting: text("hosting", {
      enum: ["live", "localhost", "company_server"],
    })
      .notNull()
      .default("live"),
    domain: text("domain"),
    techStack: text("tech_stack"),
    serverIp: text("server_ip"),
    serverOs: text("server_os"),
    serverSpecs: text("server_specs"),
    serverHealthStatus: text("server_health_status", {
      enum: ["healthy", "warning", "critical", "offline"],
    })
      .notNull()
      .default("healthy"),
    serverHealthNotes: text("server_health_notes"),
    buildCommand: text("build_command"),
    githubVisibility: text("github_visibility", {
      enum: ["public", "private", "none"],
    })
      .notNull()
      .default("none"),
    githubRepo: text("github_repo"),
    githubBranch: text("github_branch"),
    licenseType: text("license_type", {
      enum: ["perpetual", "subscription", "open_source", "enterprise", "trial"],
    })
      .notNull()
      .default("subscription"),
    status: text("status", {
      enum: ["active", "expiring_soon", "expired", "retired"],
    })
      .notNull()
      .default("active"),
    seatsTotal: bigint("seats_total", { mode: "number" }).notNull().default(1),
    seatsUsed: bigint("seats_used", { mode: "number" }).notNull().default(0),
    costCents: bigint("cost_cents", { mode: "number" }),
    billingCycle: text("billing_cycle", {
      enum: ["monthly", "annual", "one_time", "free"],
    }),
    renewalDate: bigint("renewal_date", { mode: "number" }),
    assignedTo: text("assigned_to"),
    licenseKeyEnc: text("license_key_enc"),
    serverDetailsEnc: text("server_details_enc"),
    dbConfigEnc: text("db_config_enc"),
    apisConfigEnc: text("apis_config_enc"),
    mailConfigEnc: text("mail_config_enc"),
    githubSecretsEnc: text("github_secrets_enc"),
    notesEnc: text("notes_enc"),
    tags: text("tags").notNull().default("[]"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("software_name_idx").on(table.name),
    index("software_status_idx").on(table.status),
    index("software_vendor_idx").on(table.vendor),
    index("software_hosting_idx").on(table.hosting),
    index("software_health_idx").on(table.serverHealthStatus),
  ],
);

export const dataEntries = pgTable(
  "data_entries",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    entryType: text("entry_type", {
      enum: ["server", "network", "certificate", "sop", "vendor", "custom"],
    })
      .notNull()
      .default("custom"),
    websiteId: text("website_id").references(() => websites.id, {
      onDelete: "set null",
    }),
    websiteName: text("website_name"),
    entryCategory: text("entry_category", {
      enum: ["investors_data", "products_data", "custom"],
    })
      .notNull()
      .default("investors_data"),
    customCategory: text("custom_category"),
    recordCount: bigint("record_count", { mode: "number" }).notNull().default(0),
    entryDate: bigint("entry_date", { mode: "number" }).notNull().default(0),
    trackingStatus: text("tracking_status", {
      enum: ["completed", "in_progress", "pending_review", "draft"],
    })
      .notNull()
      .default("completed"),
    category: text("category"),
    status: text("status", {
      enum: ["active", "archived", "draft"],
    })
      .notNull()
      .default("active"),
    summary: text("summary"),
    payloadEnc: text("payload_enc"),
    isConfidential: flag("is_confidential")
      .notNull()
      .default(true),
    tags: text("tags").notNull().default("[]"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("data_entries_title_idx").on(table.title),
    index("data_entries_type_idx").on(table.entryType),
    index("data_entries_status_idx").on(table.status),
    index("data_entries_website_idx").on(table.websiteId),
    index("data_entries_category_idx").on(table.entryCategory),
    index("data_entries_date_idx").on(table.entryDate),
  ],
);

export const passwords = pgTable(
  "passwords",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    category: text("category", {
      enum: ["login", "api_key", "ssh_key", "database", "certificate", "server", "other"],
    })
      .notNull()
      .default("login"),
    url: text("url"),
    usernameEnc: text("username_enc"),
    secretEnc: text("secret_enc").notNull(),
    totpSeedEnc: text("totp_seed_enc"),
    notesEnc: text("notes_enc"),
    websiteId: text("website_id").references(() => websites.id, {
      onDelete: "set null",
    }),
    softwareId: text("software_id").references(() => software.id, {
      onDelete: "set null",
    }),
    lastRotatedAt: bigint("last_rotated_at", { mode: "number" }),
    expiresAt: bigint("expires_at", { mode: "number" }),
    favorite: flag("favorite").notNull().default(false),
    tags: text("tags").notNull().default("[]"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("passwords_title_idx").on(table.title),
    index("passwords_category_idx").on(table.category),
    index("passwords_website_idx").on(table.websiteId),
    index("passwords_software_idx").on(table.softwareId),
  ],
);

export const customFields = pgTable(
  "custom_fields",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type", {
      enum: ["website", "software", "data_entry", "password"],
    }).notNull(),
    entityId: text("entity_id").notNull(),
    fieldName: text("field_name").notNull(),
    fieldType: text("field_type", {
      enum: ["text", "secret", "url", "number", "date", "boolean", "json"],
    })
      .notNull()
      .default("text"),
    isEncrypted: flag("is_encrypted")
      .notNull()
      .default(false),
    valuePlain: text("value_plain"),
    valueEnc: text("value_enc"),
    sortOrder: bigint("sort_order", { mode: "number" }).notNull().default(0),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("custom_fields_entity_idx").on(table.entityType, table.entityId),
  ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Addon Phase A — IT Ops Tables (0003_it_ops_addons)
// ─────────────────────────────────────────────────────────────────────────────

export const envConfigs = pgTable(
  "env_configs",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type", {
      enum: ["website", "software", "standalone"],
    })
      .notNull()
      .default("standalone"),
    entityId: text("entity_id"),
    entityName: text("entity_name"),
    filename: text("filename").notNull(),
    fileFormat: text("file_format", {
      enum: ["env", "json", "nginx", "yaml", "ini", "other"],
    })
      .notNull()
      .default("env"),
    environment: text("environment", {
      enum: ["production", "staging", "development", "local"],
    })
      .notNull()
      .default("production"),
    version: bigint("version", { mode: "number" }).notNull().default(1),
    isLatest: flag("is_latest").notNull().default(true),
    contentEnc: text("content_enc").notNull(),
    notes: text("notes"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("env_configs_entity_idx").on(table.entityType, table.entityId),
    index("env_configs_filename_idx").on(table.filename),
    index("env_configs_latest_idx").on(table.isLatest),
  ],
);

export const incidentLogs = pgTable(
  "incident_logs",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type", {
      enum: ["website", "software", "global"],
    })
      .notNull()
      .default("global"),
    entityId: text("entity_id"),
    entityName: text("entity_name"),
    title: text("title").notNull(),
    category: text("category", {
      enum: [
        "maintenance",
        "ssl_renewal",
        "bug_fix",
        "outage",
        "deployment",
        "security",
        "other",
      ],
    })
      .notNull()
      .default("maintenance"),
    severity: text("severity", {
      enum: ["info", "low", "medium", "high", "critical"],
    })
      .notNull()
      .default("info"),
    status: text("status", {
      enum: ["open", "investigating", "resolved"],
    })
      .notNull()
      .default("resolved"),
    occurredAt: bigint("occurred_at", { mode: "number" }).notNull(),
    resolvedAt: bigint("resolved_at", { mode: "number" }),
    notes: text("notes"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("incident_logs_entity_idx").on(table.entityType, table.entityId),
    index("incident_logs_occurred_idx").on(table.occurredAt),
    index("incident_logs_severity_idx").on(table.severity),
    index("incident_logs_category_idx").on(table.category),
  ],
);

export const runbooks = pgTable(
  "runbooks",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    category: text("category", {
      enum: [
        "recovery",
        "deployment",
        "database",
        "networking",
        "security",
        "incident",
        "other",
      ],
    })
      .notNull()
      .default("recovery"),
    severity: text("severity", {
      enum: ["routine", "urgent", "emergency"],
    })
      .notNull()
      .default("routine"),
    summary: text("summary"),
    stepsMarkdown: text("steps_markdown").notNull().default(""),
    commandsJson: text("commands_json").notNull().default("[]"),
    tags: text("tags").notNull().default("[]"),
    websiteId: text("website_id").references(() => websites.id, {
      onDelete: "set null",
    }),
    softwareId: text("software_id").references(() => software.id, {
      onDelete: "set null",
    }),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("runbooks_title_idx").on(table.title),
    index("runbooks_category_idx").on(table.category),
    index("runbooks_severity_idx").on(table.severity),
  ],
);

export const sshVpnProfiles = pgTable(
  "ssh_vpn_profiles",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    profileType: text("profile_type", {
      enum: ["ssh", "wireguard", "openvpn", "tailscale", "bastion", "other"],
    })
      .notNull()
      .default("ssh"),
    host: text("host").notNull(),
    port: bigint("port", { mode: "number" }).notNull().default(22),
    usernameEnc: text("username_enc"),
    authType: text("auth_type", {
      enum: ["key", "password", "agent", "config_file"],
    })
      .notNull()
      .default("key"),
    privateKeyEnc: text("private_key_enc"),
    passphraseEnc: text("passphrase_enc"),
    vpnConfigEnc: text("vpn_config_enc"),
    jumpHost: text("jump_host"),
    notesEnc: text("notes_enc"),
    websiteId: text("website_id").references(() => websites.id, {
      onDelete: "set null",
    }),
    softwareId: text("software_id").references(() => software.id, {
      onDelete: "set null",
    }),
    tags: text("tags").notNull().default("[]"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("ssh_vpn_profiles_name_idx").on(table.name),
    index("ssh_vpn_profiles_type_idx").on(table.profileType),
  ],
);

export const licenses = pgTable(
  "licenses",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    vendor: text("vendor"),
    licenseKeyEnc: text("license_key_enc"),
    seatsTotal: bigint("seats_total", { mode: "number" }).notNull().default(1),
    seatsUsed: bigint("seats_used", { mode: "number" }).notNull().default(0),
    costCents: bigint("cost_cents", { mode: "number" }),
    billingCycle: text("billing_cycle", {
      enum: ["monthly", "annual", "one_time", "free"],
    })
      .notNull()
      .default("annual"),
    expiresAt: bigint("expires_at", { mode: "number" }),
    status: text("status", {
      enum: ["active", "expiring_soon", "expired", "revoked"],
    })
      .notNull()
      .default("active"),
    softwareId: text("software_id").references(() => software.id, {
      onDelete: "set null",
    }),
    notesEnc: text("notes_enc"),
    tags: text("tags").notNull().default("[]"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("licenses_name_idx").on(table.name),
    index("licenses_status_idx").on(table.status),
    index("licenses_expires_idx").on(table.expiresAt),
  ],
);

export const hardwareAssets = pgTable(
  "hardware_assets",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    assetTag: text("asset_tag"),
    assetType: text("asset_type", {
      enum: ["server", "workstation", "laptop", "router", "switch", "nas", "other"],
    })
      .notNull()
      .default("server"),
    serialNumber: text("serial_number"),
    manufacturer: text("manufacturer"),
    model: text("model"),
    ipAddress: text("ip_address"),
    location: text("location"),
    assignedTo: text("assigned_to"),
    status: text("status", {
      enum: ["active", "maintenance", "spare", "retired"],
    })
      .notNull()
      .default("active"),
    warrantyExpiresAt: bigint("warranty_expires_at", { mode: "number" }),
    specsJson: text("specs_json"),
    notesEnc: text("notes_enc"),
    tags: text("tags").notNull().default("[]"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("hardware_assets_name_idx").on(table.name),
    index("hardware_assets_type_idx").on(table.assetType),
    index("hardware_assets_status_idx").on(table.status),
  ],
);

export const dependencies = pgTable(
  "dependencies",
  {
    id: text("id").primaryKey(),
    sourceType: text("source_type", {
      enum: ["website", "software", "hardware"],
    }).notNull(),
    sourceId: text("source_id").notNull(),
    targetType: text("target_type", {
      enum: ["website", "software", "hardware", "external"],
    }).notNull(),
    targetId: text("target_id").notNull(),
    dependencyType: text("dependency_type", {
      enum: ["hosts", "calls_api", "database", "dns", "auth", "storage", "other"],
    })
      .notNull()
      .default("other"),
    criticality: text("criticality", {
      enum: ["low", "medium", "high", "critical"],
    })
      .notNull()
      .default("medium"),
    notes: text("notes"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("dependencies_source_idx").on(table.sourceType, table.sourceId),
    index("dependencies_target_idx").on(table.targetType, table.targetId),
  ],
);

export type VaultConfigRow = typeof vaultConfig.$inferSelect;
export type RecoveryCodeRow = typeof recoveryCodes.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type AuditLogRow = typeof auditLogs.$inferSelect;
export type WebsiteRow = typeof websites.$inferSelect;
export type SoftwareRow = typeof software.$inferSelect;
export type DataEntryRow = typeof dataEntries.$inferSelect;
export type PasswordRow = typeof passwords.$inferSelect;
export type CustomFieldRow = typeof customFields.$inferSelect;
export type EnvConfigRow = typeof envConfigs.$inferSelect;
export type IncidentLogRow = typeof incidentLogs.$inferSelect;
export type RunbookRow = typeof runbooks.$inferSelect;
export type SshVpnProfileRow = typeof sshVpnProfiles.$inferSelect;
export type LicenseRow = typeof licenses.$inferSelect;
export type HardwareAssetRow = typeof hardwareAssets.$inferSelect;
export type DependencyRow = typeof dependencies.$inferSelect;
