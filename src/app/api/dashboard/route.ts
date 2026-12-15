import { NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { loadDashboard } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const { websiteBreakdown, remainingRecoveryCodes, kpis, softwareBreakdown,
    dataEntryBreakdown, passwordBreakdown, expirySummary, recentAudit } = await loadDashboard(10);
  return NextResponse.json({
    kpis, websiteStatusBreakdown: websiteBreakdown, softwareBreakdown,
    dataEntryBreakdown, passwordBreakdown, expirySummary,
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
