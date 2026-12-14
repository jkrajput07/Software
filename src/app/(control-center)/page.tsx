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
    softwareCounts,
    dataEntryCounts,
    passwordCounts,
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
    db.select({ count: sql<number>`count(*)` }).from(software),
    db.select({ count: sql<number>`count(*)` }).from(dataEntries),
    db.select({ count: sql<number>`count(*)` }).from(passwords),
    db.select({ count: sql<number>`count(*)` }).from(customFields),
    countRemainingRecoveryCodes(),
    getRecentAuditLogs(8),
  ]);

  const websiteBreakdown = {
    live: websiteRows.filter((w) => w.status === "live").length,
    staging: websiteRows.filter((w) => w.status === "staging").length,
    localhost: websiteRows.filter((w) => w.status === "localhost").length,
  };
  const expirySummary = summarizeWebsiteExpiries(websiteRows);

  return (
    <DashboardView
      workspaceName={session.context.vault.workspaceName}
      kpis={{
        websites: websiteRows.length,
        software: Number(softwareCounts[0]?.count ?? 0),
        dataEntries: Number(dataEntryCounts[0]?.count ?? 0),
        passwords: Number(passwordCounts[0]?.count ?? 0),
        customFields: Number(customFieldCounts[0]?.count ?? 0),
      }}
      websiteBreakdown={websiteBreakdown}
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
