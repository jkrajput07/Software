import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const vaultConfig = sqliteTable("vault_config", {
  id: integer("id").primaryKey(),
  workspaceName: text("workspace_name").notNull().default("OpsVault Control Center"),
  passwordHash: text("password_hash").notNull(),
  kdfSalt: text("kdf_salt").notNull(),
  kdfParams: text("kdf_params").notNull(),
  wrappedDek: text("wrapped_dek").notNull(),
  totpSecretEnc: text("totp_secret_enc").notNull(),
  totpEnabled: integer("totp_enabled", { mode: "boolean" }).notNull().default(false),
  totpVerifiedAt: integer("totp_verified_at"),
  lastTotpStep: integer("last_totp_step"),
  autoLockMinutes: integer("auto_lock_minutes").notNull().default(15),
  setupCompleted: integer("setup_completed", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const recoveryCodes = sqliteTable(
  "recovery_codes",
  {
    id: text("id").primaryKey(),
    codeHash: text("code_hash").notNull(),
    usedAt: integer("used_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [uniqueIndex("recovery_codes_hash_uidx").on(table.codeHash)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull(),
    status: text("status", {
      enum: ["pending_mfa", "active", "locked", "revoked"],
    })
      .notNull()
      .default("pending_mfa"),
    lastActivityAt: integer("last_activity_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    lockedAt: integer("locked_at"),
    userAgent: text("user_agent"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_uidx").on(table.tokenHash),
    index("sessions_status_idx").on(table.status),
  ],
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    eventType: text("event_type").notNull(),
    actor: text("actor").notNull().default("operator"),
    details: text("details"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("audit_logs_created_at_idx").on(table.createdAt),
    index("audit_logs_event_type_idx").on(table.eventType),
  ],
);

export const websites = sqliteTable(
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
    sslExpiresAt: integer("ssl_expires_at"),
    domainExpiresAt: integer("domain_expires_at"),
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
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("websites_name_idx").on(table.name),
    index("websites_status_idx").on(table.status),
    index("websites_env_idx").on(table.environment),
    index("websites_domain_exp_idx").on(table.domainExpiresAt),
    index("websites_ssl_exp_idx").on(table.sslExpiresAt),
  ],
);

export const software = sqliteTable(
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
    seatsTotal: integer("seats_total").notNull().default(1),
    seatsUsed: integer("seats_used").notNull().default(0),
    costCents: integer("cost_cents"),
    billingCycle: text("billing_cycle", {
      enum: ["monthly", "annual", "one_time", "free"],
    }),
    renewalDate: integer("renewal_date"),
    assignedTo: text("assigned_to"),
    licenseKeyEnc: text("license_key_enc"),
    serverDetailsEnc: text("server_details_enc"),
    dbConfigEnc: text("db_config_enc"),
    apisConfigEnc: text("apis_config_enc"),
    mailConfigEnc: text("mail_config_enc"),
    githubSecretsEnc: text("github_secrets_enc"),
    notesEnc: text("notes_enc"),
    tags: text("tags").notNull().default("[]"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("software_name_idx").on(table.name),
    index("software_status_idx").on(table.status),
    index("software_vendor_idx").on(table.vendor),
    index("software_hosting_idx").on(table.hosting),
    index("software_health_idx").on(table.serverHealthStatus),
  ],
);

export const dataEntries = sqliteTable(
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
    recordCount: integer("record_count").notNull().default(0),
    entryDate: integer("entry_date").notNull().default(0),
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
    isConfidential: integer("is_confidential", { mode: "boolean" })
      .notNull()
      .default(true),
    tags: text("tags").notNull().default("[]"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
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

export const passwords = sqliteTable(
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
    lastRotatedAt: integer("last_rotated_at"),
    expiresAt: integer("expires_at"),
    favorite: integer("favorite", { mode: "boolean" }).notNull().default(false),
    tags: text("tags").notNull().default("[]"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("passwords_title_idx").on(table.title),
    index("passwords_category_idx").on(table.category),
    index("passwords_website_idx").on(table.websiteId),
    index("passwords_software_idx").on(table.softwareId),
  ],
);

export const customFields = sqliteTable(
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
    isEncrypted: integer("is_encrypted", { mode: "boolean" })
      .notNull()
      .default(false),
    valuePlain: text("value_plain"),
    valueEnc: text("value_enc"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("custom_fields_entity_idx").on(table.entityType, table.entityId),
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
