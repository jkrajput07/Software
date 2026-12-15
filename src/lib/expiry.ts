export type ExpirySeverity = "expired" | "critical" | "warning" | "healthy" | "none";

export interface ExpiryEvaluation {
  severity: ExpirySeverity;
  daysRemaining: number | null;
  label: string;
  shortDate: string | null;
  isoDate: string | null;
}

const expiryDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function formatIsoDateInput(timestampMs: number | null | undefined): string {
  if (!timestampMs) return "";
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function parseDateInputToEpochMs(dateStr: string | null | undefined): number | null {
  if (!dateStr || !dateStr.trim()) return null;
  const trimmed = dateStr.trim();
  // Interpret YYYY-MM-DD at end of day UTC so "today" isn't prematurely expired
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T23:59:59.000Z`
    : trimmed;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

export function evaluateExpiry(
  timestampMs: number | null | undefined,
  nowMs = Date.now(),
): ExpiryEvaluation {
  if (timestampMs === null || timestampMs === undefined) {
    return {
      severity: "none",
      daysRemaining: null,
      label: "Not set",
      shortDate: null,
      isoDate: null,
    };
  }

  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) {
    return {
      severity: "none",
      daysRemaining: null,
      label: "Invalid",
      shortDate: null,
      isoDate: null,
    };
  }

  const diffMs = timestampMs - nowMs;
  const daysRemaining = Math.ceil(diffMs / MS_PER_DAY);
  const shortDate = expiryDateFormatter.format(d);
  const isoDate = d.toISOString().slice(0, 10);

  if (diffMs < 0) {
    const overdueDays = Math.max(1, Math.floor(Math.abs(diffMs) / MS_PER_DAY));
    return {
      severity: "expired",
      daysRemaining: -overdueDays,
      label: `Expired ${overdueDays}d ago`,
      shortDate,
      isoDate,
    };
  }

  if (daysRemaining <= 7) {
    return {
      severity: "critical",
      daysRemaining,
      label: daysRemaining === 0 ? "Expires today" : `${daysRemaining}d left`,
      shortDate,
      isoDate,
    };
  }

  if (daysRemaining <= 30) {
    return {
      severity: "warning",
      daysRemaining,
      label: `${daysRemaining}d left`,
      shortDate,
      isoDate,
    };
  }

  return {
    severity: "healthy",
    daysRemaining,
    label: `${daysRemaining}d left`,
    shortDate,
    isoDate,
  };
}

export interface ExpiryAlertItem {
  websiteId: string;
  websiteName: string;
  websiteUrl: string;
  kind: "domain" | "api_ssl";
  severity: "expired" | "critical" | "warning";
  daysRemaining: number;
  label: string;
  shortDate: string;
}

export interface ExpirySummary {
  expiredCount: number;
  expiringSoonCount: number;
  healthyCount: number;
  totalAlerts: number;
  alerts: ExpiryAlertItem[];
}

export function summarizeWebsiteExpiries(
  sites: Array<{
    id: string;
    name: string;
    url: string;
    domainExpiresAt: number | null;
    sslExpiresAt: number | null;
  }>,
  nowMs = Date.now(),
): ExpirySummary {
  let expiredCount = 0;
  let expiringSoonCount = 0;
  let healthyCount = 0;
  const alerts: ExpiryAlertItem[] = [];

  for (const site of sites) {
    const checks: Array<{ kind: "domain" | "api_ssl"; ts: number | null }> = [
      { kind: "domain", ts: site.domainExpiresAt },
      { kind: "api_ssl", ts: site.sslExpiresAt },
    ];

    for (const check of checks) {
      const ev = evaluateExpiry(check.ts, nowMs);
      if (ev.severity === "expired") {
        expiredCount += 1;
        alerts.push({
          websiteId: site.id,
          websiteName: site.name,
          websiteUrl: site.url,
          kind: check.kind,
          severity: "expired",
          daysRemaining: ev.daysRemaining ?? -1,
          label: ev.label,
          shortDate: ev.shortDate ?? "",
        });
      } else if (ev.severity === "critical" || ev.severity === "warning") {
        expiringSoonCount += 1;
        alerts.push({
          websiteId: site.id,
          websiteName: site.name,
          websiteUrl: site.url,
          kind: check.kind,
          severity: ev.severity,
          daysRemaining: ev.daysRemaining ?? 0,
          label: ev.label,
          shortDate: ev.shortDate ?? "",
        });
      } else if (ev.severity === "healthy") {
        healthyCount += 1;
      }
    }
  }

  alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return {
    expiredCount,
    expiringSoonCount,
    healthyCount,
    totalAlerts: expiredCount + expiringSoonCount,
    alerts,
  };
}
