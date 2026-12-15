import { loadDashboard } from "@/lib/dashboard";
import { requireWorkspace } from "@/lib/workspace";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { vault } = await requireWorkspace();
  const { remainingRecoveryCodes, expirySummary, recentAudit, ...dashboard } = await loadDashboard(8);
  return (
    <DashboardView
      {...dashboard}
      expirySummary={{ ...expirySummary, alerts: expirySummary.alerts.slice(0, 6) }}
      recentAudit={recentAudit.map(({ id, eventType, actor, createdAt }) => ({ id, eventType, actor, createdAt }))}
      workspaceName={vault.workspaceName}
      security={{
        autoLockMinutes: vault.autoLockMinutes,
        remainingRecoveryCodes,
        totpEnabled: vault.totpEnabled,
      }}
    />
  );
}
