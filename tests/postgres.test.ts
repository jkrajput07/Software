import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, expect } from "vitest";
import { createDatabase, getDb, atomic } from "./database";
import { websites } from "@/db/schema";
import { request } from "@/db/postgres";
import { encryptSecret } from "@/lib/crypto";
import { restoreEncryptedBackup } from "@/lib/backup-service";

const pg = it.runIf(process.env.VAULT_PG_TEST === "1");
const site = { id: "1", name: "São Paulo · ગુજરાત", url: "https://example.org", createdAt: 1, updatedAt: 2 };

pg("rejects an occupied import and rolls back a failed batch and restore", async () => {
  const db = getDb();
  await db.insert(websites).values(site);
  const data = await request("export");
  await expect(request("import", { data })).rejects.toThrow();
  await expect(atomic([db.delete(websites), db.insert(websites).values([site, site])])).rejects.toThrow();
  await expect(request("restore", { data: { ...data, websites: [...data.websites, ...data.websites] } })).rejects.toThrow();
  expect(await request("export")).toEqual(data);
});

pg("restores a legacy v1 encrypted SQLite backup into PostgreSQL", async () => {
  const dir = mkdtempSync(join(tmpdir(), "vault-legacy-"));
  try {
    const file = join(dir, "test.db");
    const legacy = createDatabase(file);
    try { await legacy.db.insert(websites).values(site); } finally { legacy.close(); }
    const key = randomBytes(32);
    const payload = encryptSecret(readFileSync(file).toString("base64"), key, "opsvault:backup:v1");
    await restoreEncryptedBackup(JSON.stringify({ format: "opsvault-backup-v1", payload }), key);
    expect((await getDb().select().from(websites))[0]).toMatchObject(site);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
