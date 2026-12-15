"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Database,
  Globe,
  HardDrive,
  KeyRound,
  Lock,
  Network,
  Package,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { AuditLogRow } from "@/db/schema";
import type { ExpirySummary } from "@/lib/expiry";
import type { HealthPingResult } from "@/lib/health-ping";
import type { PasswordHealthReport } from "@/lib/password-health";

interface DashboardViewProps {
  workspaceName: string;
  kpis: {
    websites: number;
    software: number;
    dataEntries: number;
    passwords: number;
    customFields: number;
  };
  websiteBreakdown: {
    live: number;
    staging: number;
    localhost: number;
  };
  softwareBreakdown: {
    live: number;
    companyServer: number;
    localhost: number;
    healthIssues: number;
  };
  dataEntryBreakdown: {
    totalRecords: number;
    investors: number;
    products: number;
  };
  passwordBreakdown: {
    favorites: number;
  };
  expirySummary: ExpirySummary;
  security: {
    autoLockMinutes: number;
    remainingRecoveryCodes: number;
    totpEnabled: boolean;
  };
  recentAudit: AuditLogRow[];
}

const AUDIT_LABELS: Record<
  string,
  { label: string; tone: "emerald" | "amber" | "indigo" | "zinc" }
> = {
  VAULT_INITIALIZED: { label: "Vault & MFA Initialized", tone: "emerald" },
  VAULT_SETUP_STARTED: { label: "Vault Setup Initiated", tone: "indigo" },
  LOGIN_PASSWORD_OK: { label: "Master Password Verified", tone: "zinc" },
  LOGIN_FAILED: { label: "Failed Password Attempt", tone: "amber" },
  MFA_VERIFIED: { label: "TOTP MFA Verified", tone: "emerald" },
  MFA_FAILED: { label: "MFA Verification Failed", tone: "amber" },
  RECOVERY_CODE_USED: { label: "Offline Recovery Code Used", tone: "amber" },
  SESSION_LOCKED: { label: "Vault Session Locked", tone: "indigo" },
  SESSION_LOGOUT: { label: "Operator Signed Out", tone: "zinc" },
  SETTINGS_UPDATED: { label: "Security Policy Updated", tone: "indigo" },
  WEBSITE_CREATED: { label: "Website Added to Vault", tone: "emerald" },
  WEBSITE_UPDATED: { label: "Website & Secrets Updated", tone: "indigo" },
  WEBSITE_DELETED: { label: "Website Removed from Vault", tone: "amber" },
  SOFTWARE_CREATED: { label: "Software Asset Added", tone: "emerald" },
  SOFTWARE_UPDATED: { label: "Software Config Updated", tone: "indigo" },
  SOFTWARE_DELETED: { label: "Software Asset Deleted", tone: "amber" },
  DATA_ENTRY_CREATED: { label: "Admin Data Entry Logged", tone: "emerald" },
  DATA_ENTRY_UPDATED: { label: "Admin Data Entry Updated", tone: "indigo" },
  DATA_ENTRY_DELETED: { label: "Admin Data Entry Deleted", tone: "amber" },
  PASSWORD_CREATED: { label: "Vault Secret Stored", tone: "emerald" },
  PASSWORD_UPDATED: { label: "Vault Secret Updated", tone: "indigo" },
  PASSWORD_DELETED: { label: "Vault Secret Deleted", tone: "amber" },
};

export function DashboardView({
  workspaceName,
  kpis,
  websiteBreakdown,
  softwareBreakdown,
  dataEntryBreakdown,
  passwordBreakdown,
  expirySummary,
  security,
  recentAudit,
}: DashboardViewProps) {
  const [autoLock, setAutoLock] = useState(security.autoLockMinutes);
  const [savingTimeout, setSavingTimeout] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Phase B: On-demand Live Health Ping & Password Health
  const [pinging, setPinging] = useState(false);
  const [pingSummary, setPingSummary] = useState<{
    total: number;
    online: number;
    unreachable: number;
    results: HealthPingResult[];
  } | null>(null);
  const [pwHealth, setPwHealth] = useState<PasswordHealthReport | null>(null);
  const [licenseSummary, setLicenseSummary] = useState<{
    total: number;
    expiringSoon: number;
    expired: number;
  } | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/passwords/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.health) setPwHealth(json.health as PasswordHealthReport);
      })
      .catch(() => {});
    fetch("/api/licenses")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.summary) setLicenseSummary(json.summary);
      })
      .catch(() => {});
  }, []);

  async function handleRestoreBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupNotice("Restoring encrypted backup...");
    try {
      const text = await file.text();
      const res = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: text,
      });
      const json = await res.json();
      if (res.ok) {
        setBackupNotice("Backup restored cleanly. Reloading...");
        setTimeout(() => window.location.reload(), 1200);
      } else {
        setBackupNotice(json.error || "Restore failed");
      }
    } catch {
      setBackupNotice("Restore failed");
    }
  }

  async function handleCheckLiveStatus() {
    setPinging(true);
    try {
      const res = await fetch("/api/health-ping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "all" }),
      });
      if (res.ok) {
        const json = await res.json();
        setPingSummary({
          total: json.summary.total,
          online: json.summary.online,
          unreachable: json.summary.unreachable,
          results: json.results ?? [],
        });
      }
    } finally {
      setPinging(false);
    }
  }

  async function handleTimeoutChange(minutes: number) {
    setSavingTimeout(true);
    setSavedNotice(false);
    try {
      const res = await fetch("/api/auth/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoLockMinutes: minutes }),
      });
      if (res.ok) {
        setAutoLock(minutes);
        setSavedNotice(true);
        window.dispatchEvent(
          new CustomEvent("opsvault:settings-updated", {
            detail: { autoLockMinutes: minutes },
          }),
        );
        setTimeout(() => setSavedNotice(false), 2000);
      }
    } finally {
      setSavingTimeout(false);
    }
  }

  const websiteSubtitle =
    kpis.websites > 0
      ? `${websiteBreakdown.live} Live • ${websiteBreakdown.staging} Staging • ${websiteBreakdown.localhost} Local`
      : "Domains, hosting & SSL endpoints";

  const softwareSubtitle =
    kpis.software > 0
      ? `${softwareBreakdown.companyServer} Server • ${softwareBreakdown.live} Live • ${softwareBreakdown.localhost} Local`
      : "Servers, builds & encrypted configs";

  const dataEntrySubtitle =
    kpis.dataEntries > 0
      ? `${dataEntryBreakdown.totalRecords.toLocaleString()} records • ${dataEntryBreakdown.investors} Investors • ${dataEntryBreakdown.products} Products`
      : "Investors, Products & admin logs";

  const passwordSubtitle =
    kpis.passwords > 0
      ? `${passwordBreakdown.favorites} Favorites • AES-256-GCM protected`
      : "Standalone encrypted credentials";

  const kpiCards = [
    {
      title: "Websites",
      value: kpis.websites,
      subtitle: websiteSubtitle,
      href: "/websites",
      icon: Globe,
      badge: "Web Ops",
      statusPill:
        expirySummary.expiredCount > 0
          ? {
              text: `${expirySummary.expiredCount} Expired`,
              cls: "border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300",
            }
          : expirySummary.expiringSoonCount > 0
            ? {
                text: `${expirySummary.expiringSoonCount} Expiring`,
                cls: "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
              }
            : kpis.websites > 0
              ? {
                  text: "Expiries OK",
                  cls: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                }
              : null,
    },
    {
      title: "Software Assets",
      value: kpis.software,
      subtitle: softwareSubtitle,
      href: "/software",
      icon: Package,
      badge: "Fleet",
      statusPill:
        softwareBreakdown.healthIssues > 0
          ? {
              text: `${softwareBreakdown.healthIssues} Alert${softwareBreakdown.healthIssues > 1 ? "s" : ""}`,
              cls: "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
            }
          : kpis.software > 0
            ? {
                text: "Healthy",
                cls: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
              }
            : null,
    },
    {
      title: "Data Entries",
      value: kpis.dataEntries,
      subtitle: dataEntrySubtitle,
      href: "/data-entry",
      icon: Database,
      badge: "Tracker",
      statusPill: null,
    },
    {
      title: "Password Vault",
      value: kpis.passwords,
      subtitle: passwordSubtitle,
      href: "/passwords",
      icon: KeyRound,
      badge: "AES-256",
      statusPill: null,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header & Security Posture Pills */}
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-white/[0.08]">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Enterprise Control Center • All Modules Active
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {workspaceName}
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Local-first asset registry and zero-knowledge encrypted operational vault.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            AES-256-GCM Active
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
            <Lock className="h-3.5 w-3.5" />
            TOTP MFA Enforced
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-300">
            <HardDrive className="h-3.5 w-3.5" />
            Offline SQLite WAL
          </span>
        </div>
      </div>

      {/* Phase B: Live Health Ping, Password Health & Dependency Map */}
      <section aria-label="IT Operations Controls" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Offline / LAN Health Ping */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#111113]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-500" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                Offline / LAN Health Ping
              </h3>
            </div>
            <button
              type="button"
              disabled={pinging}
              onClick={() => void handleCheckLiveStatus()}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
            >
              {pinging ? "Checking..." : "Check Live Status"}
            </button>
          </div>
          {pingSummary ? (
            <div className="mt-3 space-y-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {pingSummary.online} Online
                </span>
                <span className="rounded-full border border-rose-500/35 bg-rose-500/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  {pingSummary.unreachable} Unreachable
                </span>
              </div>
              {pingSummary.results.slice(0, 3).map((r) => (
                <div
                  key={`${r.kind}-${r.id}`}
                  className="flex items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-400"
                >
                  <span className="truncate">{r.name}</span>
                  <span
                    className={cn(
                      "shrink-0 font-mono font-semibold",
                      r.online ? "text-emerald-500" : "text-rose-400",
                    )}
                  >
                    {r.label}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400">
              Run an on-demand HTTP &amp; TCP ping across all live websites and local/company server IPs.
            </p>
          )}
        </div>

        {/* Password Health & Secret Rotation */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#111113]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-500" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                Password Health &amp; Rotation
              </h3>
            </div>
            <Link
              href="/passwords"
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Open Vault
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
          {pwHealth ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                Score {pwHealth.overallScore}%
              </span>
              {pwHealth.weakCount > 0 && (
                <span className="rounded-full border border-rose-500/35 bg-rose-500/12 px-2 py-0.5 font-medium text-rose-700 dark:text-rose-300">
                  {pwHealth.weakCount} Weak
                </span>
              )}
              {pwHealth.duplicateItemsCount > 0 && (
                <span className="rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
                  {pwHealth.duplicateItemsCount} Reused
                </span>
              )}
              {pwHealth.rotationDue90Count + pwHealth.rotationOverdue180Count > 0 ? (
                <span className="rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
                  {pwHealth.rotationOverdue180Count} &gt;180d · {pwHealth.rotationDue90Count} &gt;90d
                </span>
              ) : (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                  Rotations Up to Date
                </span>
              )}
            </div>
          ) : (
            <p className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400">
              Analyzing password strength, duplicate secrets, and 90/180-day rotation schedules...
            </p>
          )}
        </div>

        {/* Dependency Map, License Renewals & Encrypted Backup */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#111113]">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/dependencies"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-700 hover:text-indigo-500 dark:text-zinc-200"
            >
              <Network className="h-4 w-4 text-sky-500" />
              Dependencies &amp; Vault Backup
            </Link>
            {licenseSummary && (licenseSummary.expiringSoon > 0 || licenseSummary.expired > 0) && (
              <Link
                href="/licenses"
                className="rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300"
              >
                {licenseSummary.expired + licenseSummary.expiringSoon} License Renewal
                {licenseSummary.expired + licenseSummary.expiringSoon === 1 ? "" : "s"}
              </Link>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/backup/export"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
            >
              Export .enc Backup
            </a>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-200">
              Restore .enc
              <input
                type="file"
                accept=".enc,.json"
                className="hidden"
                onChange={(e) => void handleRestoreBackup(e)}
              />
            </label>
          </div>
          {backupNotice && (
            <p className="text-[11px] text-indigo-500">{backupNotice}</p>
          )}
        </div>
      </section>

      {/* KPI Summary Cards */}
      <section aria-label="KPI Summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.title}
                href={card.href}
                data-testid={`kpi-card-${card.title.toLowerCase().replace(/\s+/g, "-")}`}
                className="group relative flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-300 hover:shadow-sm dark:border-white/[0.08] dark:bg-[#111113] dark:hover:border-white/20 dark:hover:bg-[#151518]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-700 transition group-hover:border-indigo-500/40 group-hover:bg-indigo-500/10 group-hover:text-indigo-600 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-300 dark:group-hover:text-indigo-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {card.statusPill && (
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                          card.statusPill.cls,
                        )}
                      >
                        {card.statusPill.text}
                      </span>
                    )}
                    <ArrowUpRight className="h-4 w-4 text-zinc-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-zinc-600 dark:text-zinc-600 dark:group-hover:text-zinc-300" />
                  </div>
                </div>

                <div className="mt-5">
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                      {card.value}
                    </span>
                    <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-white/[0.06] dark:text-zinc-400">
                      {card.badge}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {card.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {card.subtitle}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Domain & API/SSL Expiry Alerts KPI Panel */}
      <section
        aria-label="Website Expiry Alerts"
        data-testid="dashboard-expiry-alerts"
        className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#111113]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {expirySummary.expiredCount > 0 ? (
              <AlertOctagon className="h-4 w-4 text-red-500" />
            ) : expirySummary.expiringSoonCount > 0 ? (
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            )}
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Domain &amp; API/SSL Expiry Monitor
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-red-700 dark:text-red-300">
              {expirySummary.expiredCount} Expired
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-amber-700 dark:text-amber-300">
              {expirySummary.expiringSoonCount} Expiring ≤30d
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              {expirySummary.healthyCount} Healthy
            </span>
            <Link
              href={expirySummary.totalAlerts > 0 ? "/websites?alerts=1" : "/websites"}
              className="ml-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Manage Websites
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {expirySummary.alerts.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
            {kpis.websites === 0
              ? "Add websites with Domain or API/SSL expiry dates in Websites Manager to enable automated color-coded expiry alerts."
              : "No expired or expiring-soon domains or API/SSL certificates detected across tracked websites."}
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {expirySummary.alerts.slice(0, 6).map((alert) => {
              const isExpired = alert.severity === "expired";
              const isCritical = alert.severity === "critical";
              return (
                <Link
                  key={`${alert.websiteId}-${alert.kind}`}
                  href={`/websites?select=${alert.websiteId}`}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition hover:brightness-95 dark:hover:brightness-110",
                    isExpired
                      ? "border-red-500/35 bg-red-500/[0.08]"
                      : isCritical
                        ? "border-rose-500/35 bg-rose-500/[0.08]"
                        : "border-amber-500/35 bg-amber-500/[0.08]",
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                      {alert.websiteName}
                    </p>
                    <p className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {alert.kind === "domain" ? "Domain Expiry" : "API / SSL Expiry"} • {alert.shortDate}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold",
                      isExpired
                        ? "bg-red-500/20 text-red-700 dark:text-red-300"
                        : isCritical
                          ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                          : "bg-amber-500/20 text-amber-700 dark:text-amber-300",
                    )}
                  >
                    {alert.label}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Operational Telemetry & Security Audit Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-white/[0.08] dark:bg-[#111113]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-500" />
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Vault Security &amp; Encryption
              </h3>
            </div>
            <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
              HEALTHY
            </span>
          </div>

          <dl className="divide-y divide-zinc-100 text-xs dark:divide-white/[0.06]">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-zinc-500 dark:text-zinc-400">At-Rest Cipher</dt>
              <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                AES-256-GCM (AAD)
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-zinc-500 dark:text-zinc-400">Key Derivation</dt>
              <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                scrypt + HKDF-SHA256
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-zinc-500 dark:text-zinc-400">MFA Protection</dt>
              <dd className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {security.totpEnabled ? "TOTP Enabled" : "Pending"}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-zinc-500 dark:text-zinc-400">
                Offline Recovery Codes
              </dt>
              <dd
                className={cn(
                  "font-mono font-medium",
                  security.remainingRecoveryCodes <= 3
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-zinc-900 dark:text-zinc-100",
                )}
              >
                {security.remainingRecoveryCodes} / 10 unused
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-zinc-500 dark:text-zinc-400">Custom Fields</dt>
              <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                {kpis.customFields} attached
              </dd>
            </div>
          </dl>

          <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/[0.08] dark:bg-[#09090B]">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <Clock className="h-3.5 w-3.5 text-zinc-400" />
                Session Auto-Lock Timeout
              </span>
              {savedNotice && (
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  Saved
                </span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[5, 15, 30, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  disabled={savingTimeout}
                  onClick={() => void handleTimeoutChange(mins)}
                  className={cn(
                    "rounded-lg border py-1.5 font-mono text-[11px] font-medium transition",
                    autoLock === mins
                      ? "border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-400 dark:hover:bg-white/5",
                  )}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-7 dark:border-white/[0.08] dark:bg-[#111113]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-500" />
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Security Audit Trail
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              <SlidersHorizontal className="h-3 w-3" />
              Latest {recentAudit.length} events
            </span>
          </div>

          {recentAudit.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No security events recorded yet.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
              {recentAudit.map((ev) => {
                const meta = AUDIT_LABELS[ev.eventType] ?? {
                  label: ev.eventType,
                  tone: "zinc" as const,
                };
                const dotColor =
                  meta.tone === "emerald"
                    ? "bg-emerald-500"
                    : meta.tone === "amber"
                      ? "bg-amber-500"
                      : meta.tone === "indigo"
                        ? "bg-indigo-500"
                        : "bg-zinc-400";

                return (
                  <li
                    key={ev.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn("h-2 w-2 shrink-0 rounded-full", dotColor)}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                          {meta.label}
                        </p>
                        <p className="truncate font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                          {ev.eventType} • {ev.actor}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                      {formatRelativeTime(ev.createdAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
