import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  customFields,
  dataEntries,
  passwords,
  software,
  websites,
} from "@/db/schema";
import {
  countRemainingRecoveryCodes,
  getCurrentSessionState,
} from "@/lib/session";
import { getRecentAuditLogs } from "@/lib/audit";
import { summarizeWebsiteExpiries } from "@/lib/expiry";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getCurrentSessionState(false);
  if (session.state !== "active") {
    return null;
  }

  const db = getDb();
  const [
    websiteRows,
    softwareRows,
    dataEntryRows,
    passwordRows,
    customFieldCounts,
    remainingRecoveryCodes,
    recentAudit,
  ] = await Promise.all([
    db
      .select({
        id: websites.id,
        name: websites.name,
        url: websites.url,
        status: websites.status,
        domainExpiresAt: websites.domainExpiresAt,
        sslExpiresAt: websites.sslExpiresAt,
      })
      .from(websites),
    db
      .select({
        id: software.id,
        hosting: software.hosting,
        serverHealthStatus: software.serverHealthStatus,
      })
      .from(software),
    db
      .select({
        id: dataEntries.id,
        entryCategory: dataEntries.entryCategory,
        recordCount: dataEntries.recordCount,
      })
      .from(dataEntries),
    db
      .select({
        id: passwords.id,
        favorite: passwords.favorite,
      })
      .from(passwords),
    db.select({ count: sql<number>`count(*)` }).from(customFields),
    countRemainingRecoveryCodes(),
    getRecentAuditLogs(8),
  ]);

  const websiteBreakdown = {
    live: websiteRows.filter((w) => w.status === "live").length,
    staging: websiteRows.filter((w) => w.status === "staging").length,
    localhost: websiteRows.filter((w) => w.status === "localhost").length,
  };

  const softwareBreakdown = {
    live: softwareRows.filter((s) => s.hosting === "live").length,
    companyServer: softwareRows.filter((s) => s.hosting === "company_server")
      .length,
    localhost: softwareRows.filter((s) => s.hosting === "localhost").length,
    healthIssues: softwareRows.filter((s) => s.serverHealthStatus !== "healthy")
      .length,
  };

  const dataEntryBreakdown = {
    totalRecords: dataEntryRows.reduce((sum, e) => sum + (e.recordCount ?? 0), 0),
    investors: dataEntryRows.filter((e) => e.entryCategory === "investors_data")
      .length,
    products: dataEntryRows.filter((e) => e.entryCategory === "products_data")
      .length,
  };

  const passwordBreakdown = {
    favorites: passwordRows.filter((p) => p.favorite).length,
  };

  const expirySummary = summarizeWebsiteExpiries(websiteRows);

  return (
    <DashboardView
      workspaceName={session.context.vault.workspaceName}
      kpis={{
        websites: websiteRows.length,
        software: softwareRows.length,
        dataEntries: dataEntryRows.length,
        passwords: passwordRows.length,
        customFields: Number(customFieldCounts[0]?.count ?? 0),
      }}
      websiteBreakdown={websiteBreakdown}
      softwareBreakdown={softwareBreakdown}
      dataEntryBreakdown={dataEntryBreakdown}
      passwordBreakdown={passwordBreakdown}
      expirySummary={expirySummary}
      security={{
        autoLockMinutes: session.context.vault.autoLockMinutes,
        remainingRecoveryCodes,
        totpEnabled: session.context.vault.totpEnabled,
      }}
      recentAudit={recentAudit}
    />
  );
}
