import { drizzle } from "drizzle-orm/pg-proxy";
import { request } from "./postgres";
import * as schema from "./schema";

const db = drizzle(async (sql, params) => ({
  rows: await request("query", { sql, params }),
}), { schema });

export function getDb() {
  return db;
}

type Statement = PromiseLike<unknown> & {
  toSQL(): { sql: string; params: unknown[] };
};

// A RETURNING clause marks a guarded write. No match aborts the entire batch.
export async function atomic(statements: Statement[]) {
  const queries = statements.map(statement => {
    const query = statement.toSQL();
    return { ...query, required: / returning /i.test(query.sql) };
  });
  await request("batch", { queries });
}
