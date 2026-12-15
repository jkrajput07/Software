import { spawn, spawnSync } from "node:child_process";
import { existsSync, openSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

const env = process.env;
if (env.PGHOST !== "127.0.0.1" || env.PGDATABASE !== "opsvault" || env.VAULT_PG_TEST) {
  throw new Error("Check local PostgreSQL settings in .env.local");
}
if (!existsSync(".next-prod/BUILD_ID")) throw new Error("Run npm run build first");
function ready() {
  const result = spawnSync("pg_isready", ["-q", "-t", "2"], { windowsHide: true });
  if (result.error) throw result.error;
  return result.status === 0;
}
let startedLocalPg = false;
if (!ready() && env.PGPORT === "55438" && existsSync("data/pg18/PG_VERSION")) {
  const log = openSync("data/server.log", "a");
  spawn("postgres", ["-D", "data/pg18", "-p", env.PGPORT, "-h", env.PGHOST], {
    windowsHide: true, stdio: ["ignore", log, log],
    env: { ...env, PGPASSWORD: "" }
  });
  startedLocalPg = true;
  for (let i = 0; i < 20 && !ready(); i++) await wait(500);
}
const check = spawnSync("psql", ["-X", "-w", "-Atc", "SELECT 1 FROM vault_config LIMIT 0"], { stdio: "inherit" });
if (check.status !== 0) throw new Error("Database unavailable or schema missing");
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], {
  stdio: "inherit", env: { ...env, NEXT_TELEMETRY_DISABLED: "1" }
});
app.on("exit", code => {
  if (startedLocalPg) {
    spawnSync("pg_ctl", ["-D", "data/pg18", "stop", "-m", "fast"], { windowsHide: true, stdio: "ignore" });
  }
  process.exitCode = code ?? 1;
});
