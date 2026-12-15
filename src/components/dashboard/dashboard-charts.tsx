"use client";

import React from "react";
import { BarChart3, PieChart, ShieldCheck } from "lucide-react";

interface DashboardChartsProps {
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
  expirySummary: {
    expiredCount: number;
    expiringSoonCount: number;
  };
  licenseSummary: {
    expired: number;
    expiringSoon: number;
  };
  security: {
    totpEnabled: boolean;
    remainingRecoveryCodes: number;
  };
  passwordScore: number | null;
}

export function DashboardCharts({
  kpis,
  websiteBreakdown,
  softwareBreakdown,
  expirySummary,
  licenseSummary,
  security,
  passwordScore,
}: DashboardChartsProps) {
  // 1. Asset Distribution Bar Chart Data
  const assetSeries = [
    { label: "Websites", value: kpis.websites, color: "#6366f1", bg: "bg-indigo-500" },
    { label: "Software", value: kpis.software, color: "#0ea5e9", bg: "bg-sky-500" },
    { label: "Passwords", value: kpis.passwords, color: "#10b981", bg: "bg-emerald-500" },
    { label: "Data Entries", value: kpis.dataEntries, color: "#8b5cf6", bg: "bg-violet-500" },
    { label: "Custom Fields", value: kpis.customFields, color: "#f59e0b", bg: "bg-amber-500" },
  ];
  const maxAsset = Math.max(1, ...assetSeries.map((s) => s.value));
  const totalAssets = assetSeries.reduce((sum, s) => sum + s.value, 0);

  // 2. Environment Distribution Donut Chart Data
  const envLive = websiteBreakdown.live + softwareBreakdown.live;
  const envStagingServer = websiteBreakdown.staging + softwareBreakdown.companyServer;
  const envLocal = websiteBreakdown.localhost + softwareBreakdown.localhost;
  const envTotal = envLive + envStagingServer + envLocal;

  const envSegments = [
    { label: "Production / Live", value: envLive, color: "#10b981", dot: "bg-emerald-500" },
    { label: "Staging / Server", value: envStagingServer, color: "#6366f1", dot: "bg-indigo-500" },
    { label: "Localhost / Dev", value: envLocal, color: "#64748b", dot: "bg-slate-500" },
  ];

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  // 3. Security & Posture Score Gauge
  const totalAlerts =
    expirySummary.expiredCount +
    expirySummary.expiringSoonCount +
    licenseSummary.expired +
    licenseSummary.expiringSoon +
    softwareBreakdown.healthIssues;

  const baseSecurityScore =
    (security.totpEnabled ? 40 : 0) +
    (security.remainingRecoveryCodes >= 5 ? 20 : security.remainingRecoveryCodes > 0 ? 10 : 0) +
    (passwordScore !== null ? Math.round(passwordScore * 0.4) : 40);
  const postureScore = Math.max(
    0,
    Math.min(100, baseSecurityScore - Math.min(25, expirySummary.expiredCount * 10 + licenseSummary.expired * 8)),
  );
  const gaugeRadius = 46;
  const gaugeCircumference = Math.PI * gaugeRadius; // semi-circle
  const gaugeDashOffset = gaugeCircumference * (1 - postureScore / 100);
  const postureTone =
    postureScore >= 80
      ? { stroke: "#10b981", text: "text-emerald-600 dark:text-emerald-400", label: "Strong Posture" }
      : postureScore >= 55
        ? { stroke: "#f59e0b", text: "text-amber-600 dark:text-amber-400", label: "Needs Attention" }
        : { stroke: "#ef4444", text: "text-rose-600 dark:text-rose-400", label: "Action Required" };

  return (
    <section
      aria-label="Analytics and Visual Overview"
      className="grid grid-cols-1 gap-4 lg:grid-cols-3"
    >
      {/* Chart 1: Asset Inventory Bar Chart */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0f1623]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <BarChart3 className="h-3.5 w-3.5" />
            </div>
            <div>
              <h3 className="text-xs font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Asset Inventory Distribution
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {totalAssets.toLocaleString()} tracked items across modules
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {assetSeries.map((item) => {
            const pct = totalAssets > 0 ? Math.round((item.value / totalAssets) * 100) : 0;
            const widthPct = item.value > 0 ? Math.max(6, Math.round((item.value / maxAsset) * 100)) : 0;
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {item.label}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    <strong className="font-semibold text-slate-900 dark:text-slate-100">
                      {item.value}
                    </strong>{" "}
                    ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800/80">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${item.bg}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chart 2: Infrastructure Environment Donut Chart */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0f1623]">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <PieChart className="h-3.5 w-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Environment Breakdown
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Websites &amp; software deployment footprint
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-4">
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                strokeWidth="10"
                className="stroke-slate-100 dark:stroke-slate-800"
              />
              {envTotal > 0 &&
                envSegments.map((seg) => {
                  if (seg.value === 0) return null;
                  const segLen = (seg.value / envTotal) * circumference;
                  const dashArray = `${segLen} ${circumference - segLen}`;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += segLen;
                  return (
                    <circle
                      key={seg.label}
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="10"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      strokeLinecap="butt"
                    />
                  );
                })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-50">
                {envTotal}
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Hosted
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-2.5">
            {envSegments.map((seg) => {
              const pct = envTotal > 0 ? Math.round((seg.value / envTotal) * 100) : 0;
              return (
                <div key={seg.label} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${seg.dot}`} />
                    <span className="truncate text-slate-600 dark:text-slate-300">
                      {seg.label}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                    {seg.value} <span className="font-normal text-slate-400">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Chart 3: Vault Security & Renewal Posture Gauge */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0f1623]">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <ShieldCheck className="h-3.5 w-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Vault Security Posture
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              MFA, recovery codes, passwords &amp; renewals
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-col items-center">
          <div className="relative h-24 w-44">
            <svg viewBox="0 0 120 70" className="h-full w-full overflow-visible">
              <path
                d="M 14 60 A 46 46 0 0 1 106 60"
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
                className="stroke-slate-100 dark:stroke-slate-800"
              />
              <path
                d="M 14 60 A 46 46 0 0 1 106 60"
                fill="none"
                stroke={postureTone.stroke}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={gaugeCircumference}
                strokeDashoffset={gaugeDashOffset}
              />
            </svg>
            <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
              <span className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-50">
                {postureScore}%
              </span>
              <span className={`text-[11px] font-semibold ${postureTone.text}`}>
                {postureTone.label}
              </span>
            </div>
          </div>

          <div className="mt-4 grid w-full grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center dark:border-slate-800/80">
            <div>
              <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {security.totpEnabled ? "Active" : "Off"}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">2FA MFA</div>
            </div>
            <div>
              <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {security.remainingRecoveryCodes}/10
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Recovery</div>
            </div>
            <div>
              <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {totalAlerts}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Alerts</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
