import { spawnSync } from "node:child_process";
const suite = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run"], {
  stdio: "inherit",
  env: { ...process.env, VAULT_PG_TEST: "1", PGDATABASE: "opsvault_test" }
});
process.exitCode = suite.status ?? 1;
