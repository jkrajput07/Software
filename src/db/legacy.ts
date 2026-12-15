import { DatabaseSync } from "node:sqlite";
import { SCHEMA_BOOTSTRAP_SQL } from "./bootstrap-sql";

export function readLegacySnapshot(file: string) {
  const source = new DatabaseSync(file, { readOnly: true });
  const data: Record<string, unknown[]> = {};
  try {
    source.exec("PRAGMA trusted_schema = OFF; BEGIN");
    for (const [, table] of SCHEMA_BOOTSTRAP_SQL.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)) {
      if (table !== "sessions") data[table] = source.prepare('SELECT * FROM "' + table + '" ORDER BY id').all();
    }
  } finally {
    source.close();
  }
  return data;
}
