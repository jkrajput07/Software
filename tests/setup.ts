import { beforeEach, vi } from "vitest";
import { request } from "@/db/postgres";

vi.mock("@/db", () => import("./database"));

if (process.env.VAULT_PG_TEST === "1") {
  process.loadEnvFile(".env.local");
  process.env.PGDATABASE = "opsvault_test";
  beforeEach(async () => {
    await request("reset_test");
  });
}
