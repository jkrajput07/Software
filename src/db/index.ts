import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle, type SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema";
import { SCHEMA_BOOTSTRAP_SQL } from "./bootstrap-sql";

export type AppDatabase = SqliteRemoteDatabase<typeof schema>;

export interface DatabaseHandle {
  db: AppDatabase;
  sqlite: DatabaseSync;
  filePath: string;
  close: () => void;
}

function normalizeParam(value: unknown): SQLInputValue {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number" || typeof value === "string" || typeof value === "bigint") {
    return value;
  }
  if (value instanceof Uint8Array) return value;
  if (value instanceof Date) return value.getTime();
  return String(value);
}

function executeStatement(
  sqlite: DatabaseSync,
  sqlText: string,
  params: unknown[],
  method: "run" | "all" | "values" | "get",
): { rows: unknown[] } {
  const stmt = sqlite.prepare(sqlText);
  const bound = params.map(normalizeParam);

  if (method === "run") {
    stmt.run(...bound);
    return { rows: [] };
  }

  stmt.setReturnArrays(true);

  if (method === "get") {
    const row = stmt.get(...bound);
    return { rows: row as unknown as unknown[] };
  }

  const rows = stmt.all(...bound);
  return { rows: rows as unknown as unknown[] };
}

const PHASE2_WEBSITE_COLUMNS: Array<{ name: string; definition: string }> = [
  { name: "tech_stack", definition: "TEXT" },
  { name: "primary_email", definition: "TEXT" },
  { name: "cloudflare_tunnel_id", definition: "TEXT" },
  { name: "github_visibility", definition: "TEXT NOT NULL DEFAULT 'none'" },
  { name: "github_repo", definition: "TEXT" },
  { name: "github_branch", definition: "TEXT" },
  { name: "admin_creds_enc", definition: "TEXT" },
  { name: "db_config_enc", definition: "TEXT" },
  { name: "cpanel_config_enc", definition: "TEXT" },
  { name: "mail_config_enc", definition: "TEXT" },
  { name: "cloudflare_config_enc", definition: "TEXT" },
  { name: "github_secrets_enc", definition: "TEXT" },
];

const PHASE3_SOFTWARE_COLUMNS: Array<{ name: string; definition: string }> = [
  { name: "hosting", definition: "TEXT NOT NULL DEFAULT 'live'" },
  { name: "domain", definition: "TEXT" },
  { name: "tech_stack", definition: "TEXT" },
  { name: "server_ip", definition: "TEXT" },
  { name: "server_os", definition: "TEXT" },
  { name: "server_specs", definition: "TEXT" },
  { name: "server_health_status", definition: "TEXT NOT NULL DEFAULT 'healthy'" },
  { name: "server_health_notes", definition: "TEXT" },
  { name: "build_command", definition: "TEXT" },
  { name: "github_visibility", definition: "TEXT NOT NULL DEFAULT 'none'" },
  { name: "github_repo", definition: "TEXT" },
  { name: "github_branch", definition: "TEXT" },
  { name: "server_details_enc", definition: "TEXT" },
  { name: "db_config_enc", definition: "TEXT" },
  { name: "apis_config_enc", definition: "TEXT" },
  { name: "mail_config_enc", definition: "TEXT" },
  { name: "github_secrets_enc", definition: "TEXT" },
];

const PHASE3_DATA_ENTRY_COLUMNS: Array<{ name: string; definition: string }> = [
  { name: "website_id", definition: "TEXT REFERENCES websites(id) ON DELETE SET NULL" },
  { name: "website_name", definition: "TEXT" },
  { name: "entry_category", definition: "TEXT NOT NULL DEFAULT 'investors_data'" },
  { name: "custom_category", definition: "TEXT" },
  { name: "record_count", definition: "INTEGER NOT NULL DEFAULT 0" },
  { name: "entry_date", definition: "INTEGER NOT NULL DEFAULT 0" },
  { name: "tracking_status", definition: "TEXT NOT NULL DEFAULT 'completed'" },
];

function ensureColumns(
  sqlite: DatabaseSync,
  table: string,
  columns: Array<{ name: string; definition: string }>,
): void {
  const existingCols = sqlite
    .prepare(`PRAGMA table_info(${table});`)
    .all() as Array<{ name: string }>;
  const existingSet = new Set(existingCols.map((c) => c.name));

  for (const col of columns) {
    if (!existingSet.has(col.name)) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${col.name} ${col.definition};`);
    }
  }
}

function applyPhaseMigrations(sqlite: DatabaseSync): void {
  ensureColumns(sqlite, "websites", PHASE2_WEBSITE_COLUMNS);
  sqlite.exec(
    "CREATE INDEX IF NOT EXISTS websites_domain_exp_idx ON websites (domain_expires_at);",
  );
  sqlite.exec(
    "CREATE INDEX IF NOT EXISTS websites_ssl_exp_idx ON websites (ssl_expires_at);",
  );

  ensureColumns(sqlite, "software", PHASE3_SOFTWARE_COLUMNS);
  sqlite.exec(
    "CREATE INDEX IF NOT EXISTS software_hosting_idx ON software (hosting);",
  );
  sqlite.exec(
    "CREATE INDEX IF NOT EXISTS software_health_idx ON software (server_health_status);",
  );

  ensureColumns(sqlite, "data_entries", PHASE3_DATA_ENTRY_COLUMNS);
  sqlite.exec(
    "CREATE INDEX IF NOT EXISTS data_entries_website_idx ON data_entries (website_id);",
  );
  sqlite.exec(
    "CREATE INDEX IF NOT EXISTS data_entries_category_idx ON data_entries (entry_category);",
  );
  sqlite.exec(
    "CREATE INDEX IF NOT EXISTS data_entries_date_idx ON data_entries (entry_date);",
  );
}

export function createDatabase(dbPath?: string): DatabaseHandle {
  const resolvedPath =
    dbPath ||
    process.env.DATABASE_PATH ||
    path.join(process.cwd(), "data", "vault.db");

  if (resolvedPath !== ":memory:") {
    const dir = path.dirname(resolvedPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const sqlite = new DatabaseSync(resolvedPath);
  sqlite.exec("PRAGMA journal_mode = WAL;");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec("PRAGMA busy_timeout = 5000;");
  sqlite.exec(SCHEMA_BOOTSTRAP_SQL);
  applyPhaseMigrations(sqlite);

  const db = drizzle(
    async (sqlText, params, method) => {
      return executeStatement(sqlite, sqlText, params, method);
    },
    async (queries) => {
      return queries.map((q) =>
        executeStatement(sqlite, q.sql, q.params, q.method),
      );
    },
    { schema },
  );

  return {
    db,
    sqlite,
    filePath: resolvedPath,
    close: () => sqlite.close(),
  };
}

const globalForDb = globalThis as unknown as {
  __opsvaultDbHandle?: DatabaseHandle;
};

export function getDatabaseHandle(): DatabaseHandle {
  const configuredPath =
    process.env.DATABASE_PATH || path.join(process.cwd(), "data", "vault.db");

  if (
    globalForDb.__opsvaultDbHandle &&
    globalForDb.__opsvaultDbHandle.filePath !== configuredPath
  ) {
    try {
      globalForDb.__opsvaultDbHandle.close();
    } catch {
      // ignore already closed
    }
    globalForDb.__opsvaultDbHandle = undefined;
  }

  if (!globalForDb.__opsvaultDbHandle) {
    globalForDb.__opsvaultDbHandle = createDatabase(configuredPath);
  }
  return globalForDb.__opsvaultDbHandle;
}

export function resetDatabaseHandle(): void {
  if (globalForDb.__opsvaultDbHandle) {
    try {
      globalForDb.__opsvaultDbHandle.close();
    } catch {
      // ignore
    }
    globalForDb.__opsvaultDbHandle = undefined;
  }
}

export function getDb(): AppDatabase {
  return getDatabaseHandle().db;
}
