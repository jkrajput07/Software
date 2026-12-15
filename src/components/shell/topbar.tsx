"use client";

import React from "react";
import { usePathname } from "next/navigation";
import {
  Clock,
  Lock,
  Search,
} from "lucide-react";
import { formatCountdown } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-items";

interface TopbarProps {
  remainingSeconds: number;
  onOpenSearch: () => void;
  onLockNow: () => void;
}

export function Topbar({
  remainingSeconds,
  onOpenSearch,
  onLockNow,
}: TopbarProps) {
  const pathname = usePathname();

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href),
    ) ?? NAV_ITEMS[0];

  const isLowTime = remainingSeconds <= 60;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 sm:gap-4 border-b border-slate-200/80 bg-white/85 px-3 sm:px-6 backdrop-blur-md">
      {/* Left: Active Module Breadcrumb */}
      <div className="flex min-w-0 items-center gap-2">
        <h1 className="truncate text-base font-semibold tracking-tight text-zinc-900">
          {currentNav.label}
        </h1>
      </div>

      {/* Center: Global Ctrl+K Search Trigger */}
      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Search workspace" data-testid="global-search-trigger"
        className="flex ml-auto shrink-0 md:shrink md:ml-0 md:w-full max-w-sm items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-500 transition hover:border-zinc-300 hover:bg-zinc-100/70"
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <span className="hidden md:block truncate">Search assets, vaults, commands...</span>
        </span>
        <kbd className="hidden lg:inline ml-3 shrink-0 rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-500">
          Ctrl K
        </kbd>
      </button>

      {/* Right: Auto-lock indicator, lock button */}
      <div className="flex items-center gap-2">
        <div
          title="Auto-lock inactivity countdown"
          className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] sm:inline-flex ${
            isLowTime
              ? "border-amber-500/40 bg-amber-500/10 text-amber-600"
              : "border-zinc-200 bg-zinc-50 text-zinc-600"
          }`}
        >
          <Clock className="h-3 w-3" />
          <span>{formatCountdown(remainingSeconds)}</span>
        </div>

        <button
          type="button"
          onClick={onLockNow}
          aria-label="Lock vault"
          title="Lock Vault Now (Ctrl+Shift+L)"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950"
        >
          <Lock className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Lock</span>
        </button>
      </div>
    </header>
  );
}
