import { expect, it } from "vitest";
import { getDb } from "@/db";
import { software, passwords, dataEntries, licenses } from "@/db/schema";
import { loadDashboard } from "@/lib/dashboard";

it.runIf(process.env.VAULT_PG_TEST === "1")("summarizes inventory and renewal boundaries without sending vault data", async () => {
  const now = Date.UTC(2026, 11, 15);
  const day = 86_400_000;
  const db = getDb();
  const base = { createdAt: now, updatedAt: now };
  expect((await loadDashboard(8, now)).dataEntryBreakdown.totalRecords).toBe(0);
  await db.insert(licenses).values([-1, 0, 30, 31].map(days => ({
    ...base, id: String(days), name: "private license", expiresAt: now + days * day,
    licenseKeyEnc: "excluded-key",
  })));
  await db.insert(passwords).values({ ...base, id: "p", title: "private password", favorite: true, secretEnc: "excluded-key" });
  await db.insert(software).values({ ...base, id: "s", name: "test", hosting: "company_server", serverHealthStatus: "warning" });
  await db.insert(dataEntries).values({ ...base, id: "d", title: "test", recordCount: 41, entryCategory: "products_data" });
  const result = await loadDashboard(8, now);
  expect(result).toMatchObject({
    kpis: { passwords: 1, software: 1, dataEntries: 1 },
    passwordBreakdown: { favorites: 1 },
    softwareBreakdown: { companyServer: 1, healthIssues: 1 },
    dataEntryBreakdown: { products: 1, totalRecords: 41 },
    licenseSummary: { expired: 1, expiringSoon: 2 },
  });
  expect(JSON.stringify(result)).not.toMatch(/private|excluded-key/);
});
