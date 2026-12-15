"use client";

import React from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Minus,
} from "lucide-react";
import type { ExpiryEvaluation } from "@/lib/expiry";
import type { GithubVisibility, WebsiteStatus } from "@/lib/website-types";
import { cn } from "@/lib/utils";

export function WebsiteStatusBadge({ status }: { status: WebsiteStatus }) {
  const styles: Record<
    WebsiteStatus,
    { label: string; dot: string; badge: string }
  > = {
    live: {
      label: "Live",
      dot: "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]",
      badge:
        "border-emerald-500/25 bg-emerald-500/10 text-emerald-700",
    },
    staging: {
      label: "Staging",
      dot: "bg-amber-500",
      badge:
        "border-amber-500/25 bg-amber-500/10 text-amber-700",
    },
    localhost: {
      label: "Localhost",
      dot: "bg-sky-500",
      badge: "border-sky-500/25 bg-sky-500/10 text-sky-700",
    },
  };

  const s = styles[status] ?? styles.live;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        s.badge,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} />
      {s.label}
    </span>
  );
}

export function ExpiryBadge({
  evaluation,
  prefix,
  compact = false,
}: {
  evaluation: ExpiryEvaluation;
  prefix?: string;
  compact?: boolean;
}) {
  if (evaluation.severity === "none") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-400">
        <Minus className="h-3 w-3" />
        {prefix ? `${prefix}: ` : ""}Not set
      </span>
    );
  }

  const config = {
    expired: {
      icon: AlertOctagon,
      classes:
        "border-red-500/35 bg-red-500/12 text-red-700",
    },
    critical: {
      icon: AlertTriangle,
      classes:
        "border-rose-500/35 bg-rose-500/12 text-rose-700",
    },
    warning: {
      icon: Clock,
      classes:
        "border-amber-500/35 bg-amber-500/12 text-amber-700",
    },
    healthy: {
      icon: CheckCircle2,
      classes:
        "border-emerald-500/25 bg-emerald-500/8 text-emerald-700",
    },
  }[evaluation.severity];

  const Icon = config.icon;

  return (
    <span
      title={evaluation.shortDate ? `${prefix ?? "Expiry"}: ${evaluation.shortDate} (${evaluation.label})` : evaluation.label}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        config.classes,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>
        {prefix ? `${prefix}: ` : ""}
        {compact ? evaluation.label : `${evaluation.shortDate ?? ""} • ${evaluation.label}`}
      </span>
    </span>
  );
}

export function GithubVisibilityBadge({
  visibility,
}: {
  visibility: GithubVisibility;
}) {
  if (visibility === "none") return null;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase",
        visibility === "private"
          ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-700"
          : "border-zinc-200 bg-zinc-100 text-zinc-600",
      )}
    >
      GH {visibility}
    </span>
  );
}
