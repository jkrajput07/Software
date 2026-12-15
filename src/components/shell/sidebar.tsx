"use client";
import { EagleBrand, workspaceCaption } from "@/components/eagle-brand";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-items";

interface SidebarProps {
  workspaceName: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onLockNow: () => void;
}

export function Sidebar({
  workspaceName,
  collapsed,
  onToggleCollapse,
  onLockNow,
}: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      data-collapsed={collapsed ? "true" : "false"}
      className={cn(
        "relative flex h-screen shrink-0 flex-col border-r border-slate-200/80 bg-white transition-[width] duration-200 ease-out dark:border-slate-800/80 dark:bg-[#0d121d]",
        collapsed ? "w-[64px]" : "w-[236px]",
      )}
    >
      {/* Workspace Brand */}
      <div
        className={cn(
          "flex h-14 items-center border-b border-zinc-200 dark:border-white/[0.08]",
          collapsed ? "justify-center px-2" : "justify-between px-3.5",
        )}
      >
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2.5 rounded-md outline-none"
          title={workspaceCaption(workspaceName) || "Eagle Eye"}
          aria-label="Eagle Eye home"
        >
          <EagleBrand compact={collapsed} />
        </Link>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar (Ctrl+B)"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/5 dark:hover:text-zinc-200"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && (
        <div className="flex justify-center border-b border-zinc-200 py-2 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar (Ctrl+B)"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/5 dark:hover:text-zinc-200"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Primary Navigation */}
      <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
        {!collapsed && (
          <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Workspace
          </div>
        )}
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <React.Fragment key={item.href}>
              {!collapsed && ["/passwords", "/incidents", "/licenses"].includes(item.href) && (
                <div className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  {item.href === "/passwords" ? "Vault" : item.href === "/incidents" ? "Service desk" : "Inventory"}
                </div>
              )}
              <Link
                aria-current={isActive ? "page" : undefined}
                aria-label={item.label}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "group relative flex items-center rounded-lg text-xs font-medium transition-colors",
                  collapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5 text-[13px]",
                  isActive
                    ? "bg-indigo-50 text-indigo-900 dark:bg-indigo-400/15 dark:text-indigo-100"
                    : "text-zinc-600 hover:bg-zinc-100/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.04] dark:hover:text-zinc-100",
                )}
              >
                {isActive && (
                  <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-r-full bg-indigo-500" />
                )}
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    isActive
                      ? "text-indigo-600 dark:text-indigo-400"
                      : "text-zinc-400 group-hover:text-zinc-600 dark:text-zinc-500 dark:group-hover:text-zinc-300",
                  )}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            </React.Fragment>
          );
        })}
      </nav>

      {/* Quick lock */}
      <div className="border-t border-zinc-200 p-2 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={onLockNow}
          title="Lock Vault Immediately (Ctrl+Shift+L)"
          className={cn(
            "flex w-full items-center rounded-lg border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-100 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:bg-white/[0.07] dark:hover:text-white",
            collapsed ? "justify-center p-2" : "justify-between px-2.5 py-2",
          )}
        >
          <span className="inline-flex items-center gap-2">
            <Lock className="h-3.5 w-3.5" />
            {!collapsed && <span>Lock Vault</span>}
          </span>
          {!collapsed && (
            <kbd className="rounded border border-zinc-200 bg-white px-1 py-0.5 font-mono text-[10px] text-zinc-400 dark:border-white/10 dark:bg-[#09090B]">
              Ctrl Shift L
            </kbd>
          )}
        </button>
      </div>
    </aside>
  );
}
