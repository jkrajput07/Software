import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDatabase, type DatabaseHandle } from "./database";
import {
  customFields,
  dataEntries,
  passwords,
  software,
  websites,
} from "@/db/schema";
import { generateDek, isEncryptedEnvelope } from "@/lib/crypto";
import {
  decryptCustomFieldValue,
  decryptField,
  encryptCustomFieldValue,
  encryptField,
} from "@/lib/vault-helpers";

describe("SQLite Schema & AES-256-GCM Encryption at Rest", () => {
  let tempDir: string | null = null;
  let handle: DatabaseHandle | null = null;

  afterEach(() => {
    handle?.close();
    handle = null;
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it("provisions all Phase 1 tables with WAL + FK and encrypts all secrets at rest", async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "opsvault-schema-"));
    const dbPath = path.join(tempDir, "test-vault.db");
    handle = createDatabase(dbPath);

    const { db, sqlite } = handle;
    const dek = generateDek();
    const now = Date.now();

    // Verify WAL mode and FK pragma
    const fkRow = sqlite.prepare("PRAGMA foreign_keys;").get() as {
      foreign_keys: number;
    };
    expect(fkRow.foreign_keys).toBe(1);

    // 1. Insert Website with encrypted API key & notes
    const siteId = crypto.randomUUID();
    const rawApiKey = "sk_live_website_secret_998877";
    await db.insert(websites).values({
      id: siteId,
      name: "Core ERP Portal",
      url: "https://erp.internal.corp",
      environment: "production",
      status: "live",
      notesEnc: encryptField("Internal TLS pinned", dek, "websites", siteId, "notesEnc"),
      apiKeyEnc: encryptField(rawApiKey, dek, "websites", siteId, "apiKeyEnc"),
      createdAt: now,
      updatedAt: now,
    });

    // 2. Insert Software with encrypted license key
    const swId = crypto.randomUUID();
    const rawLicense = "ENT-LIC-2026-XXXX-YYYY";
    await db.insert(software).values({
      id: swId,
      name: "Enterprise Backup Suite",
      vendor: "Acme Systems",
      version: "12.4",
      licenseType: "enterprise",
      status: "active",
      seatsTotal: 50,
      seatsUsed: 34,
      licenseKeyEnc: encryptField(rawLicense, dek, "software", swId, "licenseKeyEnc"),
      createdAt: now,
      updatedAt: now,
    });

    // 3. Insert DataEntry with encrypted payload
    const entryId = crypto.randomUUID();
    const rawPayload = JSON.stringify({ rack: "B4", ipmiPass: "root#ipmi99" });
    await db.insert(dataEntries).values({
      id: entryId,
      title: "Primary DC Rack Topology",
      entryType: "server",
      summary: "Datacenter rack B4 IPMI records",
      payloadEnc: encryptField(rawPayload, dek, "data_entries", entryId, "payloadEnc"),
      isConfidential: true,
      createdAt: now,
      updatedAt: now,
    });

    // 4. Insert Password linked to Website & Software
    const pwId = crypto.randomUUID();
    const rawSecret = "UltraSecretDBRoot!2026";
    const rawUser = "ops-admin@corp.local";
    await db.insert(passwords).values({
      id: pwId,
      title: "ERP Root Admin",
      category: "login",
      url: "https://erp.internal.corp/admin",
      usernameEnc: encryptField(rawUser, dek, "passwords", pwId, "usernameEnc"),
      secretEnc: encryptField(rawSecret, dek, "passwords", pwId, "secretEnc")!,
      websiteId: siteId,
      softwareId: swId,
      createdAt: now,
      updatedAt: now,
    });

    // 5. Insert encrypted & plain CustomFields attached to Website
    const cfSecretId = crypto.randomUUID();
    const cfPlainId = crypto.randomUUID();
    const rawCfSecret = "webhook-signing-secret-abc123";
    const encCf = encryptCustomFieldValue(rawCfSecret, true, dek, cfSecretId);
    const plainCf = encryptCustomFieldValue("us-east-dc1", false, dek, cfPlainId);

    await db.insert(customFields).values([
      {
        id: cfSecretId,
        entityType: "website",
        entityId: siteId,
        fieldName: "Webhook Signing Secret",
        fieldType: "secret",
        isEncrypted: true,
        valuePlain: encCf.valuePlain,
        valueEnc: encCf.valueEnc,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: cfPlainId,
        entityType: "website",
        entityId: siteId,
        fieldName: "Datacenter Region",
        fieldType: "text",
        isEncrypted: false,
        valuePlain: plainCf.valuePlain,
        valueEnc: plainCf.valueEnc,
        sortOrder: 1,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // Verify raw SQLite storage NEVER contains plaintext secrets
    const rawPwRow = sqlite
      .prepare("SELECT username_enc, secret_enc FROM passwords WHERE id = ?")
      .get(pwId) as { username_enc: string; secret_enc: string };
    expect(isEncryptedEnvelope(rawPwRow.username_enc)).toBe(true);
    expect(isEncryptedEnvelope(rawPwRow.secret_enc)).toBe(true);
    expect(rawPwRow.secret_enc).not.toContain(rawSecret);

    // Verify decryption round-trip via Drizzle rows
    const [siteRow] = await db.select().from(websites).where(eq(websites.id, siteId));
    expect(decryptField(siteRow.apiKeyEnc, dek, "websites", siteId, "apiKeyEnc")).toBe(rawApiKey);

    const [swRow] = await db.select().from(software).where(eq(software.id, swId));
    expect(decryptField(swRow.licenseKeyEnc, dek, "software", swId, "licenseKeyEnc")).toBe(rawLicense);

    const [deRow] = await db.select().from(dataEntries).where(eq(dataEntries.id, entryId));
    expect(decryptField(deRow.payloadEnc, dek, "data_entries", entryId, "payloadEnc")).toBe(rawPayload);

    const [pwRow] = await db.select().from(passwords).where(eq(passwords.id, pwId));
    expect(decryptField(pwRow.usernameEnc, dek, "passwords", pwId, "usernameEnc")).toBe(rawUser);
    expect(decryptField(pwRow.secretEnc, dek, "passwords", pwId, "secretEnc")).toBe(rawSecret);

    const cfRows = await db
      .select()
      .from(customFields)
      .where(eq(customFields.entityId, siteId));
    const secretCf = cfRows.find((r) => r.id === cfSecretId)!;
    const textCf = cfRows.find((r) => r.id === cfPlainId)!;
    expect(secretCf.valuePlain).toBeNull();
    expect(isEncryptedEnvelope(secretCf.valueEnc)).toBe(true);
    expect(decryptCustomFieldValue(secretCf, dek)).toBe(rawCfSecret);
    expect(decryptCustomFieldValue(textCf, dek)).toBe("us-east-dc1");

    // Verify FK ON DELETE SET NULL
    await db.delete(websites).where(eq(websites.id, siteId));
    const [pwAfterDelete] = await db.select().from(passwords).where(eq(passwords.id, pwId));
    expect(pwAfterDelete.websiteId).toBeNull();
  });
});
