"use client";

import React from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Globe,
  Laptop,
  PowerOff,
} from "lucide-react";
import type {
  ServerHealthStatus,
  SoftwareHosting,
} from "@/lib/software-types";
import { cn } from "@/lib/utils";

export function HostingBadge({ hosting }: { hosting: SoftwareHosting }) {
  const config: Record<
    SoftwareHosting,
    { label: string; icon: React.ComponentType<{ className?: string }>; cls: string }
  > = {
    live: {
      label: "Live",
      icon: Globe,
      cls: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700",
    },
    company_server: {
      label: "Company Server",
      icon: Cpu,
      cls: "border-indigo-500/30 bg-indigo-500/10 text-indigo-700",
    },
    localhost: {
      label: "Localhost",
      icon: Laptop,
      cls: "border-sky-500/25 bg-sky-500/10 text-sky-700",
    },
  };

  const c = config[hosting] ?? config.live;
  const Icon = c.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        c.cls,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {c.label}
    </span>
  );
}

export function ServerHealthBadge({
  health,
}: {
  health: ServerHealthStatus;
}) {
  const config: Record<
    ServerHealthStatus,
    { label: string; icon: React.ComponentType<{ className?: string }>; cls: string }
  > = {
    healthy: {
      label: "Healthy",
      icon: CheckCircle2,
      cls: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700",
    },
    warning: {
      label: "Warning",
      icon: AlertTriangle,
      cls: "border-amber-500/35 bg-amber-500/12 text-amber-700",
    },
    critical: {
      label: "Critical",
      icon: AlertOctagon,
      cls: "border-red-500/35 bg-red-500/12 text-red-700",
    },
    offline: {
      label: "Offline",
      icon: PowerOff,
      cls: "border-zinc-300 bg-zinc-100 text-zinc-600",
    },
  };

  const c = config[health] ?? {
    label: "Unknown",
    icon: Activity,
    cls: "border-zinc-200 bg-zinc-50 text-zinc-500",
  };
  const Icon = c.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        c.cls,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {c.label}
    </span>
  );
}
