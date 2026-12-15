"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Database,
  FileCode2,
  Globe,
  HardDrive,
  KeyRound,
  Lock,
  Moon,
  Package,
  PanelLeft,
  Receipt,
  Search,
  Sun,
  Terminal,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-items";
import type { GlobalSearchResult } from "@/app/api/search/route";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onToggleSidebar: () => void;
  onLockNow: () => void;
}

interface PaletteAction {
  id: string;
  group: "Navigation" | "Commands" | "Search Results";
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

const ENTITY_ICONS = {
  website: Globe,
  software: Package,
  data_entry: Database,
  password: KeyRound,
  env_config: FileCode2,
  incident: Activity,
  runbook: BookOpen,
  ssh_vpn: Terminal,
  license: Receipt,
  hardware: HardDrive,
};

export function CommandPalette({
  open,
  onClose,
  onToggleSidebar,
  onLockNow,
}: CommandPaletteProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searchResults, setSearchResults] = useState<GlobalSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSearchResults([]);
      setSelectedIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal });
        if (!res.ok) {
          if (res.status === 401) {
            router.push("/login?reason=locked");
          }
          return;
        }
        const data = await res.json();
        if (!controller.signal.aborted) {
          setSearchResults(data.results || []);
        }
      } catch {
        // ignore transient errors
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 150);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, open, router]);

  const actions = useMemo<PaletteAction[]>(() => {
    const q = query.trim().toLowerCase();

    const navActions: PaletteAction[] = NAV_ITEMS.filter(
      (item) =>
        !q ||
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q),
    ).map((item) => ({
      id: `nav:${item.href}`,
      group: "Navigation",
      title: item.label,
      subtitle: item.description,
      icon: item.icon,
      onSelect: () => {
        router.push(item.href);
        onClose();
      },
    }));

    const commandActions: PaletteAction[] = [
      {
        id: "cmd:theme",
        group: "Commands" as const,
        title: `Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`,
        subtitle: "Toggle enterprise UI appearance",
        icon: theme === "dark" ? Sun : Moon,
        onSelect: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: "cmd:sidebar",
        group: "Commands" as const,
        title: "Toggle Sidebar",
        subtitle: "Collapse or expand left navigation rail (Ctrl+B)",
        icon: PanelLeft,
        onSelect: () => {
          onToggleSidebar();
          onClose();
        },
      },
      {
        id: "cmd:lock",
        group: "Commands" as const,
        title: "Lock Vault Immediately",
        subtitle: "Purge AES-256 key from memory and lock session (Ctrl+Shift+L)",
        icon: Lock,
        onSelect: () => {
          onClose();
          onLockNow();
        },
      },
    ].filter(
      (cmd) =>
        !q ||
        cmd.title.toLowerCase().includes(q) ||
        cmd.subtitle.toLowerCase().includes(q),
    );

    const dbActions: PaletteAction[] = searchResults.map((r) => ({
      id: `res:${r.entityType}:${r.id}`,
      group: "Search Results",
      title: r.title,
      subtitle: r.subtitle,
      icon: ENTITY_ICONS[r.entityType],
      onSelect: () => {
        router.push(r.href);
        onClose();
      },
    }));

    return [...dbActions, ...navActions, ...commandActions];
  }, [query, searchResults, theme, router, onClose, toggleTheme, onToggleSidebar, onLockNow]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [actions.length, query]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          actions.length === 0 ? 0 : (prev + 1) % actions.length,
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          actions.length === 0
            ? 0
            : (prev - 1 + actions.length) % actions.length,
        );
      } else if (e.key === "Enter") {
        e.preventDefault();
        actions[selectedIndex]?.onSelect();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, actions, selectedIndex, onClose]);

  if (!open) return null;

  const grouped = new Map<PaletteAction["group"], PaletteAction[]>();
  for (const act of actions) {
    const list = grouped.get(act.group) ?? [];
    list.push(act);
    grouped.set(act.group, list);
  }

  let runningIdx = 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Command and Search Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[14vh] backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs shadow-2xl dark:border-white/15 dark:bg-[#111113]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3 dark:border-white/10">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search websites, software, data entries, vault titles, or commands..."
            className="w-full bg-transparent text-sm text-zinc-900 placeholder-zinc-400 outline-none dark:text-zinc-100 dark:placeholder-zinc-500"
          />
          {searching && (
            <span className="shrink-0 font-mono text-[10px] text-zinc-400">
              Searching...
            </span>
          )}
          <kbd className="shrink-0 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-white/10 dark:bg-[#09090B]">
            ESC
          </kbd>
        </div>

        {/* Results & Commands */}
        <div className="max-h-[360px] overflow-y-auto p-2">
          {actions.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No matching assets or commands for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            Array.from(grouped.entries()).map(([groupName, groupItems]) => (
              <div key={groupName} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  {groupName}
                </div>
                {groupItems.map((item) => {
                  const idx = runningIdx++;
                  const Icon = item.icon;
                  const active = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={item.onSelect}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition",
                        active
                          ? "bg-zinc-100 text-zinc-950 dark:bg-white/[0.08] dark:text-white"
                          : "text-zinc-700 dark:text-zinc-300",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
                            active
                              ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                              : "border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-400",
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium">{item.title}</p>
                          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      {active && (
                        <ArrowRight className="ml-2 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-4 py-2 text-[11px] text-zinc-500 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-400">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-mono">↑↓</kbd> Navigate
            </span>
            <span>
              <kbd className="font-mono">↵</kbd> Select
            </span>
          </div>
          <span className="font-mono text-[10px]">
            Metadata Index Only • Secrets Stay Encrypted
          </span>
        </div>
      </div>
    </div>
  );
}
