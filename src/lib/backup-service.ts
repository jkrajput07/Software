import fs from "node:fs";
import { getDatabaseHandle, resetDatabaseHandle } from "@/db";
import { decryptSecret, encryptSecret } from "./crypto";

const BACKUP_AAD = "opsvault:backup:v1";
const SQLITE_MAGIC = "SQLite format 3\0";

export interface EncryptedBackupEnvelope {
  format: "opsvault-backup-v1";
  exportedAt: number;
  payload: string;
}

export function exportEncryptedBackup(dek: Buffer): string {
  const handle = getDatabaseHandle();
  // Checkpoint WAL so the main .db file contains all committed transactions
  handle.sqlite.exec("PRAGMA wal_checkpoint(TRUNCATE);");
  const rawBytes = fs.readFileSync(handle.filePath);
  const b64 = rawBytes.toString("base64");
  const payload = encryptSecret(b64, dek, BACKUP_AAD);

  const envelope: EncryptedBackupEnvelope = {
    format: "opsvault-backup-v1",
    exportedAt: Date.now(),
    payload,
  };
  return JSON.stringify(envelope, null, 2);
}

export function restoreEncryptedBackup(
  rawEnvelopeText: string,
  dek: Buffer,
): { restoredBytes: number; backupPath: string } {
  let parsed: EncryptedBackupEnvelope;
  try {
    parsed = JSON.parse(rawEnvelopeText) as EncryptedBackupEnvelope;
  } catch {
    throw new Error("Invalid .enc backup file format");
  }

  if (parsed?.format !== "opsvault-backup-v1" || typeof parsed.payload !== "string") {
    throw new Error("Unsupported backup envelope version");
  }

  const decryptedB64 = decryptSecret(parsed.payload, dek, BACKUP_AAD);
  const dbBytes = Buffer.from(decryptedB64, "base64");

  if (dbBytes.subarray(0, 16).toString("utf8") !== SQLITE_MAGIC) {
    throw new Error("Decrypted payload is not a valid SQLite database");
  }

  const handle = getDatabaseHandle();
  const targetPath = handle.filePath;
  const backupPath = `${targetPath}.bak`;

  // Close current handle before swapping the database file
  resetDatabaseHandle();

  if (fs.existsSync(targetPath)) {
    fs.copyFileSync(targetPath, backupPath);
  }
  for (const suffix of ["-wal", "-shm"]) {
    const walPath = `${targetPath}${suffix}`;
    if (fs.existsSync(walPath)) {
      fs.rmSync(walPath, { force: true });
    }
  }

  fs.writeFileSync(targetPath, dbBytes);
  // Re-initialize handle to ensure schema sync
  getDatabaseHandle();

  return { restoredBytes: dbBytes.length, backupPath };
}
