import { existsSync } from "node:fs";
import { readLegacySnapshot } from "./legacy";
import { request } from "./postgres";
async function main() {
  if (existsSync(".env.local")) {
    process.loadEnvFile(".env.local");
  }
  const file = process.argv[2];
  if (!file) {
    await request("migrate");
    console.log("PostgreSQL schema initialized");
    return;
  }
  const data = readLegacySnapshot(file);
  console.log("Verified rows:", await request("import", { data }));
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
