import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabaseHandle, resetDatabaseHandle } from "./database";
import { passwords, software, websites } from "@/db/schema";
import { encryptField } from "@/lib/vault-helpers";
import {
  createDependency,
  deleteDependency,
  listDependencies,
} from "@/lib/dependency-service";
import { parseHostPort, pingHttp, pingTcp } from "@/lib/health-ping";
import {
  analyzePasswordVaultHealth,
  evaluatePasswordStrength,
} from "@/lib/password-health";

let tempDir: string;
let dbPath: string;
const dek = crypto.randomBytes(32);

beforeAll(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "opsvault-addon-b-"));
  dbPath = path.join(tempDir, "test.db");
  process.env.DATABASE_PATH = dbPath;
  resetDatabaseHandle();
});

afterAll(() => {
  resetDatabaseHandle();
  delete process.env.DATABASE_PATH;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("Addon Phase B — Dependency Map, Health Ping & Password Health", () => {
  it("links websites and software to shared resources and computes outage impact", async () => {
    const handle = getDatabaseHandle();
    const now = Date.now();
    await handle.db.insert(websites).values({
      id: "w-1",
      name: "Customer Portal",
      url: "https://portal.local",
      createdAt: now,
      updatedAt: now,
    });
    await handle.db.insert(software).values({
      id: "s-1",
      name: "Billing API",
      createdAt: now,
      updatedAt: now,
    });

    const d1 = await createDependency({
      sourceType: "website",
      sourceId: "w-1",
      targetType: "external",
      targetId: "Shared Postgres Primary",
      dependencyType: "database",
      criticality: "critical",
    });
    const d2 = await createDependency({
      sourceType: "software",
      sourceId: "s-1",
      targetType: "external",
      targetId: "Shared Postgres Primary",
      dependencyType: "database",
      criticality: "high",
    });

    const map = await listDependencies();
    expect(map.impactNodes).toHaveLength(1);
    expect(map.impactNodes[0].targetName).toBe("Shared Postgres Primary");
    expect(map.impactNodes[0].impactedCount).toBe(2);
    expect(map.impactNodes[0].highestCriticality).toBe("critical");

    expect(await deleteDependency(d1.id)).toBe(true);
    expect(await deleteDependency(d2.id)).toBe(true);
  });

  it("pings live HTTP endpoints and local TCP ports accurately", async () => {
    expect(parseHostPort("10.0.0.5:5432")).toEqual({ host: "10.0.0.5", port: 5432 });

    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("ok");
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    const prevAllowPrivate = process.env.OPSVAULT_ALLOW_PRIVATE_HEALTH_PING;
    process.env.OPSVAULT_ALLOW_PRIVATE_HEALTH_PING = "true";
    try {
      const httpRes = await pingHttp(`http://127.0.0.1:${port}/`);
      expect(httpRes.online).toBe(true);
      expect(httpRes.statusCode).toBe(200);
      expect(httpRes.label).toBe("Online (200 OK)");

      const tcpRes = await pingTcp("127.0.0.1", port);
      expect(tcpRes.online).toBe(true);
      expect(tcpRes.label).toBe(`Online (TCP:${port})`);
    } finally {
      if (prevAllowPrivate === undefined) delete process.env.OPSVAULT_ALLOW_PRIVATE_HEALTH_PING;
      else process.env.OPSVAULT_ALLOW_PRIVATE_HEALTH_PING = prevAllowPrivate;
      server.close();
    }
  });

  it("analyzes password strength, duplicate secrets, and 90/180-day rotation reminders", async () => {
    expect(evaluatePasswordStrength("admin123").level).toBe("weak");
    expect(evaluatePasswordStrength("X9!kL2#pQ8$mR4@zT7").level).toBe("strong");

    const handle = getDatabaseHandle();
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const dupSecret = "ReusedPass123!";
    await handle.db.insert(passwords).values([
      {
        id: "pw-1",
        title: "Old Admin Login",
        category: "login",
        secretEnc: encryptField("admin123", dek, "passwords", "pw-1", "secretEnc")!,
        lastRotatedAt: now - 200 * dayMs,
        createdAt: now - 200 * dayMs,
        updatedAt: now - 200 * dayMs,
      },
      {
        id: "pw-2",
        title: "Service A Key",
        category: "api_key",
        secretEnc: encryptField(dupSecret, dek, "passwords", "pw-2", "secretEnc")!,
        lastRotatedAt: now - 100 * dayMs,
        createdAt: now - 100 * dayMs,
        updatedAt: now - 100 * dayMs,
      },
      {
        id: "pw-3",
        title: "Service B Key",
        category: "api_key",
        secretEnc: encryptField(dupSecret, dek, "passwords", "pw-3", "secretEnc")!,
        lastRotatedAt: now - 10 * dayMs,
        createdAt: now - 10 * dayMs,
        updatedAt: now - 10 * dayMs,
      },
    ]);

    const report = await analyzePasswordVaultHealth(dek, now);
    expect(report.total).toBe(3);
    expect(report.weakCount).toBe(1);
    expect(report.duplicateGroupsCount).toBe(1);
    expect(report.duplicateItemsCount).toBe(2);
    expect(report.rotationOverdue180Count).toBe(1);
    expect(report.rotationDue90Count).toBe(1);
  });
});
