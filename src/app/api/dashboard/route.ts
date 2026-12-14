import { NextResponse } from "next/server";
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

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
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
    getRecentAuditLogs(10),
  ]);

  const websiteStatusBreakdown = {
    live: websiteRows.filter((w) => w.status === "live").length,
    localhost: websiteRows.filter((w) => w.status === "localhost").length,
    staging: websiteRows.filter((w) => w.status === "staging").length,
  };
  const expirySummary = summarizeWebsiteExpiries(websiteRows);

  return NextResponse.json({
    kpis: {
      websites: websiteRows.length,
      software: Number(softwareCounts[0]?.count ?? 0),
      dataEntries: Number(dataEntryCounts[0]?.count ?? 0),
      passwords: Number(passwordCounts[0]?.count ?? 0),
      customFields: Number(customFieldCounts[0]?.count ?? 0),
    },
    websiteStatusBreakdown,
    expirySummary,
    security: {
      workspaceName: session.context.vault.workspaceName,
      cipher: "AES-256-GCM",
      kdf: "scrypt (N=32768, r=8, p=1)",
      totpEnabled: session.context.vault.totpEnabled,
      autoLockMinutes: session.context.vault.autoLockMinutes,
      remainingRecoveryCodes,
      idleRemainingMs: session.context.idleRemainingMs,
    },
    recentAudit,
  });
}
