import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readLegacySnapshot } from "@/db/legacy";
import { request } from "@/db/postgres";
import { decryptSecret, encryptSecret } from "./crypto";

const FORMAT = "opsvault-postgres-v2";

export async function exportEncryptedBackup(dek: Buffer): Promise<string> {
  const data = await request("export");
  return JSON.stringify({
    format: FORMAT,
    exportedAt: Date.now(),
    payload: encryptSecret(JSON.stringify(data), dek, FORMAT),
  });
}

export async function restoreEncryptedBackup(text: string, dek: Buffer) {
  const envelope = JSON.parse(text);
  if (envelope?.format === "opsvault-backup-v1" && typeof envelope.payload === "string") {
    const bytes = Buffer.from(decryptSecret(envelope.payload, dek, "opsvault:backup:v1"), "base64");
    const directory = mkdtempSync(join(tmpdir(), "opsvault-"));
    const file = join(directory, "legacy.db");
    try {
      writeFileSync(file, bytes, { mode: 0o600 });
      const restoredRows = await request("legacy", { data: readLegacySnapshot(file) });
      return { restoredBytes: bytes.length, restoredRows };
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
  if (envelope?.format !== FORMAT || typeof envelope.payload !== "string") {
    throw new Error("Expected a PostgreSQL v2 backup");
  }
  const raw = decryptSecret(envelope.payload, dek, FORMAT);
  const restoredRows = await request("restore", { data: JSON.parse(raw) });
  return { restoredBytes: Buffer.byteLength(raw), restoredRows };
}
