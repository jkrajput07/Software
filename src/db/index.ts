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
