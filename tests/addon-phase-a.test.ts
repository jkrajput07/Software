import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDatabaseHandle, resetDatabaseHandle } from "./database";
import { envConfigs, websites } from "@/db/schema";
import {
  createEnvConfigSnapshot,
  deleteEnvConfig,
  getEnvConfigById,
  listEnvConfigs,
} from "@/lib/env-config-service";
import {
  createIncident,
  deleteIncident,
  listIncidents,
  updateIncident,
} from "@/lib/incident-service";
import {
  createRunbook,
  deleteRunbook,
  listRunbooks,
  updateRunbook,
} from "@/lib/runbook-service";

let tempDir: string;
let dbPath: string;
const dek = crypto.randomBytes(32);

beforeAll(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "opsvault-addon-a-"));
  dbPath = path.join(tempDir, "test.db");
  process.env.DATABASE_PATH = dbPath;
  resetDatabaseHandle();
});

afterAll(() => {
  resetDatabaseHandle();
  delete process.env.DATABASE_PATH;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("Addon Phase A — IT Ops Schema & Modules", () => {
  it("creates all 7 addon tables without disturbing existing Phase 1-3 tables", async () => {
    const handle = getDatabaseHandle();
    const tables = handle.sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table';")
      .all() as Array<{ name: string }>;
    const names = new Set(tables.map((t) => t.name));

    for (const expected of [
      "websites",
      "software",
      "data_entries",
      "passwords",
      "env_configs",
      "incident_logs",
      "runbooks",
      "ssh_vpn_profiles",
      "licenses",
      "hardware_assets",
      "dependencies",
    ]) {
      expect(names.has(expected)).toBe(true);
    }

    // Verify existing Phase 2 website insert still works alongside addon tables
    const now = Date.now();
    await handle.db.insert(websites).values({
      id: "site-intact-1",
      name: "Core Portal",
      url: "https://portal.example.com",
      createdAt: now,
      updatedAt: now,
    });
    const rows = await handle.db
      .select()
      .from(websites)
      .where(eq(websites.id, "site-intact-1"));
    expect(rows).toHaveLength(1);
  });

  it("encrypts .env snapshots at rest and tracks version history", async () => {
    const v1 = await createEnvConfigSnapshot(
      {
        entityType: "website",
        entityId: "site-intact-1",
        entityName: "Core Portal",
        filename: ".env",
        environment: "production",
        content: "DATABASE_URL=postgres://user:secret1@localhost/db",
        notes: "Initial production env",
      },
      dek,
    );
    expect(v1.version).toBe(1);
    expect(v1.isLatest).toBe(true);
    expect(v1.content).toContain("secret1");

    // Verify ciphertext at rest does not contain plaintext secret
    const handle = getDatabaseHandle();
    const [rawRow] = await handle.db
      .select()
      .from(envConfigs)
      .where(eq(envConfigs.id, v1.id));
    expect(rawRow.contentEnc).not.toContain("secret1");
    expect(rawRow.contentEnc).not.toContain("DATABASE_URL");

    // Create v2 for the same file
    const v2 = await createEnvConfigSnapshot(
      {
        entityType: "website",
        entityId: "site-intact-1",
        entityName: "Core Portal",
        filename: ".env",
        environment: "production",
        content: "DATABASE_URL=postgres://user:secret2@localhost/db",
        notes: "Rotated DB password",
      },
      dek,
    );
    expect(v2.version).toBe(2);
    expect(v2.isLatest).toBe(true);
    expect(v2.versions).toHaveLength(2);

    // Listing latestOnly should return only v2
    const listed = await listEnvConfigs({
      entityType: "website",
      entityId: "site-intact-1",
    });
    expect(listed.configs).toHaveLength(1);
    expect(listed.configs[0].version).toBe(2);

    // Deleting v2 promotes v1 back to latest
    expect(await deleteEnvConfig(v2.id)).toBe(true);
    const reloadedV1 = await getEnvConfigById(v1.id, dek);
    expect(reloadedV1?.isLatest).toBe(true);
    expect(reloadedV1?.content).toContain("secret1");
  });

  it("records, filters, resolves, and deletes incident logs", async () => {
    const inc = await createIncident({
      entityType: "website",
      entityId: "site-intact-1",
      entityName: "Core Portal",
      title: "Wildcard SSL certificate renewal",
      category: "ssl_renewal",
      severity: "medium",
      status: "open",
      notes: "Renewing via Certbot DNS-01",
    });
    expect(inc.status).toBe("open");

    const updated = await updateIncident(inc.id, { status: "resolved" });
    expect(updated?.status).toBe("resolved");
    expect(updated?.resolvedAt).not.toBeNull();

    const filtered = await listIncidents({
      entityType: "website",
      entityId: "site-intact-1",
      category: "ssl_renewal",
    });
    expect(filtered.incidents).toHaveLength(1);
    expect(filtered.incidents[0].title).toBe("Wildcard SSL certificate renewal");

    expect(await deleteIncident(inc.id)).toBe(true);
  });

  it("creates, searches, updates, and deletes runbooks with command blocks", async () => {
    const rb = await createRunbook({
      title: "Nginx 502 Bad Gateway Recovery",
      category: "recovery",
      severity: "emergency",
      summary: "Restart upstream workers and reload Nginx config",
      stepsMarkdown: "1. Check nginx -t\n2. Restart pm2 app\n3. Reload nginx",
      commands: [
        {
          label: "Test & Reload Nginx",
          command: "sudo nginx -t && sudo systemctl reload nginx",
          description: "",
        },
      ],
      tags: ["nginx", "502", "recovery"],
    });
    expect(rb.commands).toHaveLength(1);

    const searchRes = await listRunbooks({ search: "systemctl reload nginx" });
    expect(searchRes.runbooks).toHaveLength(1);
    expect(searchRes.runbooks[0].id).toBe(rb.id);

    const updated = await updateRunbook(rb.id, {
      title: "Nginx 502 Recovery SOP v2",
      category: "recovery",
      severity: "urgent",
      summary: "Updated recovery steps",
      stepsMarkdown: rb.stepsMarkdown,
      commands: rb.commands,
      tags: ["nginx"],
    });
    expect(updated?.title).toBe("Nginx 502 Recovery SOP v2");

    expect(await deleteRunbook(rb.id)).toBe(true);
  });
});
