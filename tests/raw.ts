import type { DatabaseSync } from "node:sqlite";
import { request } from "@/db/postgres";

export async function rawRowForTest(sqlite: DatabaseSync, query: string, ...params: string[]) {
  if (process.env.VAULT_PG_TEST !== "1") return sqlite.prepare(query).get(...params);
  let index = 0;
  const sql = "SELECT row_to_json(t) FROM (" + query.replaceAll("?", () => "$" + ++index) + ") t";
  const rows = await request("query", { sql, params });
  return rows[0]?.[0];
}
