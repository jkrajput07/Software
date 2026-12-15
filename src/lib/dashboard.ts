import { count, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { customFields, dataEntries, licenses, passwords, software, websites } from "@/db/schema";
import { getRecentAuditLogs } from "./audit";
import { summarizeWebsiteExpiries } from "./expiry";
import { countRemainingRecoveryCodes } from "./session";

const DAY = 86_400_000;
const matching = (condition: ReturnType<typeof sql>) =>
  sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

export async function loadDashboard(auditLimit: number, now = Date.now()) {
  const db = getDb();
  const [sites, [apps], [entries], [vault], [fields], [renewals], remainingRecoveryCodes, recentAudit] =
    await Promise.all([
      db.select({
        id: websites.id, name: websites.name, url: websites.url, status: websites.status,
        domainExpiresAt: websites.domainExpiresAt, sslExpiresAt: websites.sslExpiresAt,
      }).from(websites),
      db.select({
        total: count(),
        live: matching(sql`${software.hosting} = 'live'`),
        companyServer: matching(sql`${software.hosting} = 'company_server'`),
        localhost: matching(sql`${software.hosting} = 'localhost'`),
        healthIssues: matching(sql`${software.serverHealthStatus} <> 'healthy'`),
      }).from(software),
      db.select({
        total: count(),
        totalRecords: sql<number>`cast(coalesce(sum(${dataEntries.recordCount}), 0) as bigint)`.mapWith(Number),
        investors: matching(sql`${dataEntries.entryCategory} = 'investors_data'`),
        products: matching(sql`${dataEntries.entryCategory} = 'products_data'`),
      }).from(dataEntries),
      db.select({ total: count(), favorites: matching(sql`${passwords.favorite}`) }).from(passwords),
      db.select({ total: count() }).from(customFields),
      // Match the license manager's ceiling of remaining days, including day zero.
      db.select({
        expired: matching(sql`${licenses.expiresAt} <> 0 and ${licenses.expiresAt} <= ${now - DAY}`),
        expiringSoon: matching(sql`${licenses.expiresAt} <> 0 and ${licenses.expiresAt} > ${now - DAY}
          and ${licenses.expiresAt} <= ${now + 30 * DAY}`),
      }).from(licenses),
      countRemainingRecoveryCodes(),
      getRecentAuditLogs(auditLimit),
    ]);
  const websiteBreakdown = { live: 0, staging: 0, localhost: 0 };
  for (const { status } of sites) {
    if (status === "live" || status === "staging" || status === "localhost") websiteBreakdown[status]++;
  }
  const { total: softwareCount, ...softwareBreakdown } = apps;
  const { total: entryCount, ...dataEntryBreakdown } = entries;
  return {
    kpis: { websites: sites.length, software: softwareCount, dataEntries: entryCount,
      passwords: vault.total, customFields: fields.total },
    websiteBreakdown, softwareBreakdown, dataEntryBreakdown,
    passwordBreakdown: { favorites: vault.favorites },
    expirySummary: summarizeWebsiteExpiries(sites, now),
    licenseSummary: renewals, remainingRecoveryCodes, recentAudit,
  };
}
