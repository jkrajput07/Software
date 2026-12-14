"use client";

import React from "react";
import { usePathname } from "next/navigation";
import {
  Clock,
  Lock,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";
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
  const { theme, toggleTheme } = useTheme();

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href),
    ) ?? NAV_ITEMS[0];

  const isLowTime = remainingSeconds <= 60;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-200 bg-white/80 px-5 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#09090B]/80">
      {/* Left: Active Module Breadcrumb */}
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
          OpsVault
        </span>
        <span className="text-xs text-zinc-300 dark:text-zinc-700">/</span>
        <h1 className="truncate text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          {currentNav.label}
        </h1>
      </div>

      {/* Center: Global Ctrl+K Search Trigger */}
      <button
        type="button"
        onClick={onOpenSearch}
        data-testid="global-search-trigger"
        className="flex w-full max-w-sm items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-500 transition hover:border-zinc-300 hover:bg-zinc-100/70 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-400 dark:hover:border-white/20 dark:hover:bg-[#18181B]"
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <span className="truncate">Search assets, vaults, commands...</span>
        </span>
        <kbd className="ml-3 shrink-0 rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-500 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-400">
          Ctrl K
        </kbd>
      </button>

      {/* Right: Auto-lock indicator, theme toggle, lock button */}
      <div className="flex items-center gap-2">
        <div
          title="Auto-lock inactivity countdown"
          className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] sm:inline-flex ${
            isLowTime
              ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300"
              : "border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-400"
          }`}
        >
          <Clock className="h-3 w-3" />
          <span>{formatCountdown(remainingSeconds)}</span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle dark/light theme"
          title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100"
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onLockNow}
          aria-label="Lock vault"
          title="Lock Vault Now (Ctrl+Shift+L)"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
        >
          <Lock className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Lock</span>
        </button>
      </div>
    </header>
  );
}
