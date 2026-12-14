import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDatabaseHandle, resetDatabaseHandle } from "@/db";
import { generateDek, isEncryptedEnvelope } from "@/lib/crypto";
import {
  addSoftwareCustomField,
  createSoftware,
  deleteSoftware,
  deleteSoftwareCustomField,
  getSoftwareById,
  listSoftware,
  updateSoftware,
} from "@/lib/software-service";
import { emptySoftwareForm } from "@/lib/software-types";
import {
  createDataEntry,
  deleteDataEntry,
  getDataEntryById,
  listDataEntries,
  updateDataEntry,
} from "@/lib/data-entry-service";
import { emptyDataEntryForm } from "@/lib/data-entry-types";
import {
  createPassword,
  deletePassword,
  getPasswordById,
  listPasswords,
  togglePasswordFavorite,
  updatePassword,
} from "@/lib/password-service";
import { emptyPasswordForm } from "@/lib/password-types";
import { createWebsite } from "@/lib/websites-service";
import { emptyWebsiteForm } from "@/lib/website-types";

describe("Phase 3: Software Manager, Data Entry Tracker & Manual Password Vault", () => {
  let tempDir: string;
  const originalDbPath = process.env.DATABASE_PATH;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "opsvault-phase3-"));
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

  it("Software Manager: full CRUD, AES-256 at rest, hosting/health filters, build command & dynamic custom fields", async () => {
    const dek = generateDek();
    const sshSecret = "SshRootPass!Server45";
    const dbPass = "PgSyncDb!9922";
    const apiKey = "sk_internal_sync_api_7788";
    const smtpPass = "SmtpSync!3344";
    const ghPat = "ghp_CompanyServerDeployToken99";
    const cfSecret = "docker_registry_pat_secret_5566";
    const buildCmd =
      "git pull origin main && npm ci && npm run build && pm2 restart erp-sync";

    const created = await createSoftware(
      {
        ...emptySoftwareForm(),
        name: "ERP Inventory Sync",
        version: "3.2.0",
        hosting: "company_server",
        domain: "https://sync.corp.local",
        techStack: "Node.js 22, PostgreSQL, Redis, PM2",
        serverDetails: {
          ip: "192.168.50.12",
          os: "Ubuntu 24.04 LTS",
          specs: "16 vCPU, 64GB RAM, 2TB NVMe",
          sshUser: "deploy",
          sshPort: "2222",
          sshPasswordOrKey: sshSecret,
          accessNotes: "VPN required",
        },
        dbConfig: {
          engine: "PostgreSQL 16",
          host: "127.0.0.1",
          port: "5432",
          databaseName: "erp_sync",
          username: "sync_rw",
          password: dbPass,
          notes: "",
        },
        apisConfig: {
          baseUrl: "https://sync.corp.local/api",
          endpoints: "/health\n/v1/sync",
          apiKeys: apiKey,
          authNotes: "X-API-Key header",
        },
        mailConfig: {
          mode: "smtp",
          smtpHost: "smtp.office365.com",
          smtpPort: "587",
          smtpEncryption: "STARTTLS",
          smtpUser: "alerts@corp.local",
          smtpPassword: smtpPass,
          graphTenantId: "",
          graphClientId: "",
          graphClientSecret: "",
          senderEmail: "alerts@corp.local",
          notes: "",
        },
        githubConfig: {
          visibility: "private",
          repo: "https://github.com/corp/erp-sync",
          branch: "main",
          tokenOrSshNotes: ghPat,
        },
        buildCommand: buildCmd,
        serverHealthStatus: "warning",
        serverHealthNotes: "CPU 35%, RAM 48/64GB, Disk 82% full — expand volume soon",
        notes: "Runs every 5 minutes via cron",
        customFields: [
          {
            fieldName: "Docker Registry PAT",
            fieldType: "secret",
            isEncrypted: true,
            value: cfSecret,
            sortOrder: 0,
          },
          {
            fieldName: "Rack Location",
            fieldType: "text",
            isEncrypted: false,
            value: "HQ-ServerRoom-R2",
            sortOrder: 1,
          },
        ],
      },
      dek,
    );

    // Raw SQLite inspection: zero plaintext secrets on disk
    const { sqlite } = getDatabaseHandle();
    const rawRow = sqlite
      .prepare(
        `SELECT server_details_enc, db_config_enc, apis_config_enc,
                mail_config_enc, github_secrets_enc, notes_enc
         FROM software WHERE id = ?`,
      )
      .get(created.id) as Record<string, string>;

    for (const val of Object.values(rawRow)) {
      expect(isEncryptedEnvelope(val)).toBe(true);
    }
    const joined = Object.values(rawRow).join(" ");
    for (const s of [sshSecret, dbPass, apiKey, smtpPass, ghPat]) {
      expect(joined).not.toContain(s);
    }

    // Decrypted round-trip
    const loaded = await getSoftwareById(created.id, dek);
    expect(loaded!.buildCommand).toBe(buildCmd);
    expect(loaded!.serverDetails.sshPasswordOrKey).toBe(sshSecret);
    expect(loaded!.dbConfig.password).toBe(dbPass);
    expect(loaded!.apisConfig.apiKeys).toBe(apiKey);
    expect(loaded!.mailConfig.smtpPassword).toBe(smtpPass);
    expect(loaded!.githubConfig.tokenOrSshNotes).toBe(ghPat);
    expect(loaded!.customFields).toHaveLength(2);
    expect(
      loaded!.customFields.find((f) => f.fieldName === "Docker Registry PAT")
        ?.value,
    ).toBe(cfSecret);

    // Add Live & Localhost entries and test filters
    await createSoftware(
      { ...emptySoftwareForm(), name: "Cloud Analytics", hosting: "live" },
      dek,
    );
    await createSoftware(
      { ...emptySoftwareForm(), name: "Local Report Tool", hosting: "localhost" },
      dek,
    );

    const all = await listSoftware();
    expect(all.counts).toEqual({
      all: 3,
      live: 1,
      localhost: 1,
      company_server: 1,
    });
    expect(all.healthSummary.issues).toBe(1);

    const serverOnly = await listSoftware({ hosting: "company_server" });
    expect(serverOnly.items).toHaveLength(1);
    expect(serverOnly.items[0].buildCommand).toBe(buildCmd);

    const issuesOnly = await listSoftware({ health: "issues" });
    expect(issuesOnly.items).toHaveLength(1);

    // Inline custom field add & delete
    const added = await addSoftwareCustomField(
      created.id,
      {
        fieldName: "Backup Bucket",
        fieldType: "text",
        isEncrypted: false,
        value: "nas://backups/erp-sync",
        sortOrder: 2,
      },
      dek,
    );
    expect(added).not.toBeNull();
    expect((await getSoftwareById(created.id, dek))!.customFields).toHaveLength(3);
    expect(await deleteSoftwareCustomField(created.id, added!.id)).toBe(true);

    // Update & Delete
    const updated = await updateSoftware(
      created.id,
      {
        ...emptySoftwareForm(),
        name: "ERP Inventory Sync v3.3",
        version: "3.3.0",
        hosting: "company_server",
        serverHealthStatus: "healthy",
        buildCommand: "npm run deploy:prod",
      },
      dek,
    );
    expect(updated!.version).toBe("3.3.0");
    expect(updated!.serverHealthStatus).toBe("healthy");

    expect(await deleteSoftware(created.id)).toBe(true);
    expect(await getSoftwareById(created.id, dek)).toBeNull();
  });

  it("Admin Panel Data Entry Tracker: Investors, Products & Custom categories with encrypted notes", async () => {
    const dek = generateDek();

    const site = await createWebsite(
      {
        ...emptyWebsiteForm(),
        name: "Corporate Investor Portal",
        url: "https://investors.corp.local",
        status: "live",
      },
      dek,
    );

    const secretNote = "Approved by CFO — batch checksum sha256:abcdef123";
    const e1 = await createDataEntry(
      {
        ...emptyDataEntryForm(),
        title: "Q4 Investor Relations Update",
        websiteId: site.id,
        entryCategory: "investors_data",
        recordCount: 48,
        details: "Uploaded 48 investor statements and quarterly PDFs",
        entryDate: "2026-12-14",
        trackingStatus: "completed",
        notes: secretNote,
      },
      dek,
    );

    await createDataEntry(
      {
        ...emptyDataEntryForm(),
        title: "Winter SKU Catalog Import",
        websiteId: site.id,
        entryCategory: "products_data",
        recordCount: 320,
        details: "320 products imported with pricing tiers",
        entryDate: "2026-12-13",
        trackingStatus: "in_progress",
      },
      dek,
    );

    const e3 = await createDataEntry(
      {
        ...emptyDataEntryForm(),
        title: "Partner Directory Refresh",
        websiteId: null,
        websiteName: "Partner Hub",
        entryCategory: "custom",
        customCategory: "Partners Data",
        recordCount: 25,
        details: "25 distributor profiles updated",
        entryDate: "2026-12-12",
        trackingStatus: "pending_review",
      },
      dek,
    );

    // Raw SQLite verification for encrypted notes
    const { sqlite } = getDatabaseHandle();
    const rawNote = sqlite
      .prepare("SELECT payload_enc FROM data_entries WHERE id = ?")
      .get(e1.id) as { payload_enc: string };
    expect(isEncryptedEnvelope(rawNote.payload_enc)).toBe(true);
    expect(rawNote.payload_enc).not.toContain(secretNote);

    const loaded = await getDataEntryById(e1.id, dek);
    expect(loaded!.notes).toBe(secretNote);
    expect(loaded!.websiteName).toBe("Corporate Investor Portal");
    expect(loaded!.categoryLabel).toBe("Investors Data");

    const all = await listDataEntries();
    expect(all.summary).toEqual({
      totalEntries: 3,
      totalRecords: 393,
      investorsCount: 1,
      productsCount: 1,
      customCount: 1,
    });

    const customOnly = await listDataEntries({ category: "custom" });
    expect(customOnly.items).toHaveLength(1);
    expect(customOnly.items[0].categoryLabel).toBe("Partners Data");

    const updated = await updateDataEntry(
      e3.id,
      {
        ...emptyDataEntryForm(),
        title: "Partner Directory Refresh (Final)",
        websiteName: "Partner Hub",
        entryCategory: "custom",
        customCategory: "Partners Data",
        recordCount: 30,
        entryDate: "2026-12-14",
        trackingStatus: "completed",
      },
      dek,
    );
    expect(updated!.recordCount).toBe(30);
    expect(updated!.trackingStatus).toBe("completed");

    expect(await deleteDataEntry(e3.id)).toBe(true);
  });

  it("Manual Password Vault: zero-leak listing, AES-256 storage, favorites, rotation & delete", async () => {
    const dek = generateDek();
    const rawSecret = "Vault-Super-Secret-Key!#2026";
    const rawUser = "root-ops@corp.local";
    const rawTotp = "JBSWY3DPEHPK3PXP";
    const rawNotes = "Store offline backup key in safe #2";

    const created = await createPassword(
      {
        ...emptyPasswordForm(),
        title: "Primary Firewall Admin",
        category: "server",
        url: "https://192.168.1.1:8443",
        username: rawUser,
        secret: rawSecret,
        totpSeed: rawTotp,
        notes: rawNotes,
        favorite: true,
      },
      dek,
    );

    // Raw SQLite inspection: ZERO plaintext secrets on disk
    const { sqlite } = getDatabaseHandle();
    const raw = sqlite
      .prepare(
        "SELECT username_enc, secret_enc, totp_seed_enc, notes_enc FROM passwords WHERE id = ?",
      )
      .get(created.id) as Record<string, string>;
    for (const col of Object.values(raw)) {
      expect(isEncryptedEnvelope(col)).toBe(true);
    }
    const blob = Object.values(raw).join(" ");
    for (const s of [rawUser, rawSecret, rawTotp, rawNotes]) {
      expect(blob).not.toContain(s);
    }

    // List does NOT leak plaintext secret
    const listed = await listPasswords({ search: "Firewall" });
    expect(listed.items).toHaveLength(1);
    expect(listed.counts.favorites).toBe(1);
    expect(JSON.stringify(listed)).not.toContain(rawSecret);

    // Detail decrypts accurately
    const detail = await getPasswordById(created.id, dek);
    expect(detail!.username).toBe(rawUser);
    expect(detail!.secret).toBe(rawSecret);
    expect(detail!.totpSeed).toBe(rawTotp);
    expect(detail!.notes).toBe(rawNotes);

    // Favorite toggle
    const toggled = await togglePasswordFavorite(created.id);
    expect(toggled!.favorite).toBe(false);

    // Update rotates secret cleanly
    const rotated = await updatePassword(
      created.id,
      {
        ...emptyPasswordForm(),
        title: "Primary Firewall Admin",
        category: "server",
        url: "https://192.168.1.1:8443",
        username: rawUser,
        secret: "Rotated-Firewall-Secret!2027",
        notes: "Rotated annually",
        favorite: true,
      },
      dek,
    );
    expect(rotated!.secret).toBe("Rotated-Firewall-Secret!2027");

    expect(await deletePassword(created.id)).toBe(true);
    expect(await getPasswordById(created.id, dek)).toBeNull();
  });
});
