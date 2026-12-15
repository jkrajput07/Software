import { rawRowForTest } from "./raw";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, getDatabaseHandle, resetDatabaseHandle } from "./database";
import { generateDek, isEncryptedEnvelope } from "@/lib/crypto";
import { evaluateExpiry, summarizeWebsiteExpiries } from "@/lib/expiry";
import {
  addWebsiteCustomField,
  createWebsite,
  deleteWebsite,
  deleteWebsiteCustomField,
  getWebsiteById,
  listWebsites,
  updateWebsite,
} from "@/lib/websites-service";
import { emptyWebsiteForm } from "@/lib/website-types";

describe("Phase 2: Websites Manager — CRUD, Encryption, Expiry Alerts & Custom Fields", () => {
  let tempDir: string;
  const originalDbPath = process.env.DATABASE_PATH;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "opsvault-phase2-"));
    process.env.DATABASE_PATH = path.join(tempDir, "vault.db");
    resetDatabaseHandle();
  });

  afterEach(() => {
    resetDatabaseHandle();
    if (originalDbPath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = originalDbPath;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("evaluates Domain and API/SSL expiry severities accurately", () => {
    const now = Date.UTC(2026, 11, 14, 12, 0, 0);
    const day = 24 * 60 * 60 * 1000;

    expect(evaluateExpiry(null, now).severity).toBe("none");
    expect(evaluateExpiry(now - 3 * day, now).severity).toBe("expired");
    expect(evaluateExpiry(now + 4 * day, now).severity).toBe("critical");
    expect(evaluateExpiry(now + 18 * day, now).severity).toBe("warning");
    expect(evaluateExpiry(now + 90 * day, now).severity).toBe("healthy");

    const summary = summarizeWebsiteExpiries(
      [
        {
          id: "w1",
          name: "Expired Site",
          url: "https://expired.local",
          domainExpiresAt: now - 2 * day,
          sslExpiresAt: now + 10 * day,
        },
        {
          id: "w2",
          name: "Healthy Site",
          url: "https://healthy.local",
          domainExpiresAt: now + 120 * day,
          sslExpiresAt: now + 60 * day,
        },
      ],
      now,
    );

    expect(summary.expiredCount).toBe(1);
    expect(summary.expiringSoonCount).toBe(1);
    expect(summary.healthyCount).toBe(2);
    expect(summary.totalAlerts).toBe(2);
    expect(summary.alerts[0].severity).toBe("expired");
    expect(summary.alerts[1].severity).toBe("warning");
  });

  it("creates, encrypts all secrets at rest, filters, edits, manages custom fields, and deletes websites", async () => {
    const dek = generateDek();
    const now = Date.now();
    const isoInDays = (days: number) =>
      new Date(now + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const adminPass = "Adm1n-Sup3r-S3cr3t!";
    const dbPass = "Pg-Pr0d-DbPass#99";
    const cpanelPass = "cP@nel-Root-4455";
    const smtpPass = "Smtp-Relay-Pass#77";
    const graphSecret = "AzGraph-ClientSecret-XYZ";
    const cfToken = "eyJhIjoiY2Z0dW5uZWx0b2tlbiJ9";
    const ghSecret = "ghp_EnterpriseDeployToken123456";
    const customSecretVal = "whsec_live_custom_stripe_987654";

    const created = await createWebsite(
      {
        ...emptyWebsiteForm(),
        name: "Core Billing Portal",
        url: "https://billing.enterprise.local",
        status: "live",
        techStack: "Next.js, PostgreSQL, Nginx, Cloudflare",
        primaryEmail: "billing-ops@enterprise.local",
        hostingProvider: "Hetzner Dedicated",
        registrar: "Cloudflare Registrar",
        domainExpiresAt: isoInDays(12), // warning (<= 30d)
        sslExpiresAt: isoInDays(-5), // expired
        adminCreds: {
          url: "https://billing.enterprise.local/admin",
          username: "root_admin",
          password: adminPass,
          notes: "Requires hardware key",
        },
        dbConfig: {
          engine: "PostgreSQL 16",
          host: "10.0.10.25",
          port: "5432",
          databaseName: "billing_prod",
          username: "billing_rw",
          password: dbPass,
          notes: "Daily pg_dump to NAS",
        },
        cpanelConfig: {
          url: "https://cpanel.enterprise.local:2083",
          host: "10.0.10.20",
          port: "2083",
          username: "cpbilling",
          password: cpanelPass,
          notes: "AutoSSL enabled",
        },
        mailConfig: {
          mode: "both",
          smtpHost: "smtp.office365.com",
          smtpPort: "587",
          smtpEncryption: "STARTTLS",
          smtpUser: "relay@enterprise.local",
          smtpPassword: smtpPass,
          graphTenantId: "tenant-1111",
          graphClientId: "client-2222",
          graphClientSecret: graphSecret,
          senderEmail: "billing@enterprise.local",
          notes: "Graph API primary, SMTP fallback",
        },
        cloudflareConfig: {
          tunnelId: "cf-tun-99887766",
          tunnelName: "billing-edge-01",
          hostnames: "billing.enterprise.local\napi.billing.enterprise.local",
          ports: "http://127.0.0.1:3000\nhttp://127.0.0.1:4000",
          tunnelToken: cfToken,
          notes: "Zero Trust policy applied",
        },
        githubConfig: {
          visibility: "private",
          repo: "https://github.com/enterprise/billing-portal",
          branch: "main",
          tokenOrSshNotes: ghSecret,
        },
        notes: "Tier-1 production revenue portal.",
        customFields: [
          {
            fieldName: "Stripe Webhook Secret",
            fieldType: "secret",
            isEncrypted: true,
            value: customSecretVal,
            sortOrder: 0,
          },
          {
            fieldName: "Cost Center",
            fieldType: "text",
            isEncrypted: false,
            value: "FIN-OPS-01",
            sortOrder: 1,
          },
        ],
      },
      dek,
    );

    // Inspect raw SQLite storage: NO plaintext secrets may appear on disk
    const { sqlite } = getDatabaseHandle();
    const rawRow = await rawRowForTest(sqlite, `SELECT admin_creds_enc, db_config_enc, cpanel_config_enc, mail_config_enc,
                cloudflare_config_enc, github_secrets_enc, notes_enc
         FROM websites WHERE id = ?`, created.id) as Record<string, string>;

    for (const col of Object.values(rawRow)) {
      expect(isEncryptedEnvelope(col)).toBe(true);
    }
    const combinedRaw = Object.values(rawRow).join(" ");
    for (const secret of [
      adminPass,
      dbPass,
      cpanelPass,
      smtpPass,
      graphSecret,
      cfToken,
      ghSecret,
    ]) {
      expect(combinedRaw).not.toContain(secret);
    }

    const rawCustomSecret = await rawRowForTest(sqlite, `SELECT value_plain, value_enc, is_encrypted FROM custom_fields
         WHERE entity_id = ? AND field_name = ?`, created.id, "Stripe Webhook Secret") as {
      value_plain: string | null;
      value_enc: string;
      is_encrypted: number;
    };
    expect(Number(rawCustomSecret.is_encrypted)).toBe(1);
    expect(rawCustomSecret.value_plain).toBeNull();
    expect(isEncryptedEnvelope(rawCustomSecret.value_enc)).toBe(true);
    expect(rawCustomSecret.value_enc).not.toContain(customSecretVal);

    // Verify full decrypted round-trip
    const loaded = await getWebsiteById(created.id, dek);
    expect(loaded).not.toBeNull();
    expect(loaded!.adminCreds.password).toBe(adminPass);
    expect(loaded!.dbConfig.password).toBe(dbPass);
    expect(loaded!.cpanelConfig.password).toBe(cpanelPass);
    expect(loaded!.mailConfig.smtpPassword).toBe(smtpPass);
    expect(loaded!.mailConfig.graphClientSecret).toBe(graphSecret);
    expect(loaded!.cloudflareConfig.tunnelToken).toBe(cfToken);
    expect(loaded!.githubConfig.tokenOrSshNotes).toBe(ghSecret);
    expect(loaded!.domainExpiry.severity).toBe("warning");
    expect(loaded!.sslExpiry.severity).toBe("expired");
    expect(loaded!.customFields).toHaveLength(2);
    expect(
      loaded!.customFields.find((f) => f.fieldName === "Stripe Webhook Secret")
        ?.value,
    ).toBe(customSecretVal);

    // Add Staging & Localhost sites and verify status/search/alert filtering
    await createWebsite(
      {
        ...emptyWebsiteForm(),
        name: "Local Dev Sandbox",
        url: "http://localhost:3001",
        status: "localhost",
        techStack: "Vite, Node.js",
        domainExpiresAt: isoInDays(200),
      },
      dek,
    );
    await createWebsite(
      {
        ...emptyWebsiteForm(),
        name: "Staging Storefront",
        url: "https://staging.store.local",
        status: "staging",
        techStack: "Next.js, Redis",
      },
      dek,
    );

    const allList = await listWebsites();
    expect(allList.counts).toEqual({ all: 3, live: 1, localhost: 1, staging: 1 });
    expect(allList.expirySummary.expiredCount).toBe(1);
    expect(allList.expirySummary.expiringSoonCount).toBe(1);

    const localhostOnly = await listWebsites({ status: "localhost" });
    expect(localhostOnly.items).toHaveLength(1);
    expect(localhostOnly.items[0].name).toBe("Local Dev Sandbox");

    const alertList = await listWebsites({ alertOnly: true });
    expect(alertList.items).toHaveLength(1);
    expect(alertList.items[0].id).toBe(created.id);

    const searchByTunnel = await listWebsites({ search: "cf-tun-9988" });
    expect(searchByTunnel.items).toHaveLength(1);
    expect(searchByTunnel.items[0].id).toBe(created.id);

    // Inline add & delete dynamic custom field
    const addedCf = await addWebsiteCustomField(
      created.id,
      {
        fieldName: "Sentry DSN",
        fieldType: "secret",
        isEncrypted: true,
        value: "https://secret@sentry.local/42",
        sortOrder: 2,
      },
      dek,
    );
    expect(addedCf).not.toBeNull();
    let afterInlineAdd = await getWebsiteById(created.id, dek);
    expect(afterInlineAdd!.customFields).toHaveLength(3);

    const removedCf = await deleteWebsiteCustomField(created.id, addedCf!.id);
    expect(removedCf).toBe(true);
    afterInlineAdd = await getWebsiteById(created.id, dek);
    expect(afterInlineAdd!.customFields).toHaveLength(2);

    // Full manual update (change status, rotate password, extend SSL expiry)
    const updated = await updateWebsite(
      created.id,
      {
        ...emptyWebsiteForm(),
        name: "Core Billing Portal v2",
        url: "https://billing.enterprise.local",
        status: "staging",
        techStack: "Next.js 15, PostgreSQL 17",
        primaryEmail: "ops@enterprise.local",
        domainExpiresAt: isoInDays(180),
        sslExpiresAt: isoInDays(90),
        adminCreds: {
          url: "https://billing.enterprise.local/admin",
          username: "root_admin",
          password: "Rotated-Admin-Password#2027",
          notes: "",
        },
        customFields: [
          {
            fieldName: "Rotated Key",
            fieldType: "secret",
            isEncrypted: true,
            value: "new_secret_val",
            sortOrder: 0,
          },
        ],
      },
      dek,
    );
    expect(updated!.name).toBe("Core Billing Portal v2");
    expect(updated!.status).toBe("staging");
    expect(updated!.adminCreds.password).toBe("Rotated-Admin-Password#2027");
    expect(updated!.sslExpiry.severity).toBe("healthy");
    expect(updated!.customFields).toHaveLength(1);

    // Delete website & verify custom_fields cascade cleanup
    const deleted = await deleteWebsite(created.id);
    expect(deleted).toBe(true);
    expect(await getWebsiteById(created.id, dek)).toBeNull();
    const orphanCfs = await rawRowForTest(sqlite, "SELECT count(*) as c FROM custom_fields WHERE entity_id = ?", created.id) as { c: number };
    expect(orphanCfs.c).toBe(0);
  });

  it("auto-migrates a legacy Phase 1 SQLite websites table cleanly", () => {
    const legacyPath = path.join(tempDir, "legacy-phase1.db");
    const legacySqlite = new DatabaseSync(legacyPath);
    legacySqlite.exec(`
      CREATE TABLE websites (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        environment TEXT NOT NULL DEFAULT 'production',
        status TEXT NOT NULL DEFAULT 'live',
        category TEXT,
        hosting_provider TEXT,
        registrar TEXT,
        ssl_expires_at INTEGER,
        domain_expires_at INTEGER,
        admin_url TEXT,
        notes_enc TEXT,
        api_key_enc TEXT,
        tags TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      INSERT INTO websites (id, name, url, created_at, updated_at)
      VALUES ('legacy-1', 'Legacy Site', 'https://legacy.local', 1000, 1000);
    `);
    legacySqlite.close();

    const upgraded = createDatabase(legacyPath);
    try {
      const cols = upgraded.sqlite
        .prepare("PRAGMA table_info(websites);")
        .all() as Array<{ name: string }>;
      const names = new Set(cols.map((c) => c.name));
      expect(names.has("tech_stack")).toBe(true);
      expect(names.has("primary_email")).toBe(true);
      expect(names.has("cloudflare_tunnel_id")).toBe(true);
      expect(names.has("admin_creds_enc")).toBe(true);
      expect(names.has("db_config_enc")).toBe(true);
      expect(names.has("cpanel_config_enc")).toBe(true);
      expect(names.has("mail_config_enc")).toBe(true);
      expect(names.has("cloudflare_config_enc")).toBe(true);
      expect(names.has("github_secrets_enc")).toBe(true);

      const preserved = upgraded.sqlite
        .prepare("SELECT name FROM websites WHERE id = 'legacy-1'")
        .get() as { name: string };
      expect(preserved.name).toBe("Legacy Site");
    } finally {
      upgraded.close();
    }
  });
});
