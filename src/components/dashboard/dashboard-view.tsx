"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Database,
  Globe,
  HardDrive,
  KeyRound,
  Lock,
  Package,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { AuditLogRow } from "@/db/schema";

interface DashboardViewProps {
  workspaceName: string;
  kpis: {
    websites: number;
    software: number;
    dataEntries: number;
    passwords: number;
    customFields: number;
  };
  security: {
    autoLockMinutes: number;
    remainingRecoveryCodes: number;
    totpEnabled: boolean;
  };
  recentAudit: AuditLogRow[];
}

const AUDIT_LABELS: Record<string, { label: string; tone: "emerald" | "amber" | "indigo" | "zinc" }> = {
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
};

export function DashboardView({
  workspaceName,
  kpis,
  security,
  recentAudit,
}: DashboardViewProps) {
  const [autoLock, setAutoLock] = useState(security.autoLockMinutes);
  const [savingTimeout, setSavingTimeout] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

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

  const kpiCards = [
    {
      title: "Websites",
      value: kpis.websites,
      subtitle: "Domains, hosting & SSL endpoints",
      href: "/websites",
      icon: Globe,
      badge: "Inventory",
    },
    {
      title: "Software Assets",
      value: kpis.software,
      subtitle: "Licenses, seats & encrypted keys",
      href: "/software",
      icon: Package,
      badge: "Licensing",
    },
    {
      title: "Data Entries",
      value: kpis.dataEntries,
      subtitle: "Structured encrypted ops records",
      href: "/data-entry",
      icon: Database,
      badge: "Operations",
    },
    {
      title: "Password Vault",
      value: kpis.passwords,
      subtitle: "AES-256-GCM credentials & tokens",
      href: "/passwords",
      icon: KeyRound,
      badge: "Encrypted",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header & Security Posture Pills */}
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-white/[0.08]">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Enterprise Control Center • Phase 1 Ready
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
                  <ArrowUpRight className="h-4 w-4 text-zinc-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-zinc-600 dark:text-zinc-600 dark:group-hover:text-zinc-300" />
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

      {/* Operational Telemetry & Security Audit Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Vault Security & Session Policy */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-white/[0.08] dark:bg-[#111113]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-500" />
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Vault Security & Encryption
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

          {/* Auto-Lock Timeout Selector */}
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

        {/* Recent Security Audit Trail */}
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
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", dotColor)} />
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
