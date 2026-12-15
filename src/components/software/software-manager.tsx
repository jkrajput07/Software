"use client";

import dynamic from "next/dynamic";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  Eye,
  Layers,
  Lock,
  Package,
  Plus,
  Search,
  Terminal,
  Trash2,
} from "lucide-react";
import type { HealthPingResult } from "@/lib/health-ping";
import type { ListSoftwareResult } from "@/lib/software-service";
import type {
  SoftwareDetailDTO,
  SoftwareHosting,
  SoftwareListItemDTO,
} from "@/lib/software-types";
import { cn } from "@/lib/utils";
import { GithubVisibilityBadge } from "@/components/websites/badges";
import { HostingBadge, ServerHealthBadge } from "./software-badges";
const SoftwareSlideover = dynamic(() => import("./software-slideover").then(m => m.SoftwareSlideover));
const SoftwareEditorDrawer = dynamic(() => import("./software-editor-drawer").then(m => m.SoftwareEditorDrawer));

interface SoftwareManagerProps {
  initialData: ListSoftwareResult;
}

export function SoftwareManager({ initialData }: SoftwareManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState<ListSoftwareResult>(initialData);
  const [hostingFilter, setHostingFilter] = useState<SoftwareHosting | "all">(
    "all",
  );
  const [issuesOnly, setIssuesOnly] = useState(
    searchParams.get("health") === "issues",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);

  const [slideoverOpen, setSlideoverOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<SoftwareDetailDTO | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SoftwareDetailDTO | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pinging, setPinging] = useState(false);
  const [liveStatusMap, setLiveStatusMap] = useState<Record<string, HealthPingResult>>({});

  async function handleCheckLiveStatus() {
    setPinging(true);
    try {
      const res = await fetch("/api/health-ping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "software" }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          results: HealthPingResult[];
          summary: { online: number; unreachable: number };
        };
        const next: Record<string, HealthPingResult> = {};
        for (const r of json.results) next[r.id] = r;
        setLiveStatusMap(next);
        showToast(
          `Live check complete: ${json.summary.online} online, ${json.summary.unreachable} unreachable.`,
        );
      }
    } finally {
      setPinging(false);
    }
  }

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const refreshList = useCallback(async () => {
    const res = await fetch("/api/software");
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      setData((await res.json()) as ListSoftwareResult);
    }
  }, [router]);

  const detailRequest = useRef<AbortController | null>(null);
  useEffect(() => () => detailRequest.current?.abort(), []);

  const openDetailById = useCallback(
    async (id: string) => {
      detailRequest.current?.abort();
      const controller = new AbortController();
      detailRequest.current = controller;
      setSelectedItem(null);
      setSlideoverOpen(true);
      setDetailLoading(true);
      try {
        const res = await fetch(`/api/software/${encodeURIComponent(id)}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (res.status === 401) {
          router.push("/login?reason=locked");
          return;
        }
        if (res.ok) {
          const json = (await res.json()) as { software: SoftwareDetailDTO };
          if (!controller.signal.aborted) setSelectedItem(json.software);
        } else {
          setSlideoverOpen(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSlideoverOpen(false);
          showToast("Unable to load details. Please retry.");
        }
      } finally {
        if (!controller.signal.aborted) setDetailLoading(false);
      }
    },
    [router, showToast],
  );

  useEffect(() => {
    const selectId = searchParams.get("select");
    if (selectId) void openDetailById(selectId);
  }, [searchParams, openDetailById]);

  const filteredItems = useMemo<SoftwareListItemDTO[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.items.filter((item) => {
      if (hostingFilter !== "all" && item.hosting !== hostingFilter) return false;
      if (issuesOnly && item.serverHealthStatus === "healthy") return false;
      if (q) {
        const hay = [
          item.name,
          item.version,
          item.domain,
          item.techStack,
          item.serverIp,
          item.serverOs,
          item.serverSpecs,
          item.githubRepo,
          item.buildCommand,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.items, hostingFilter, issuesOnly, searchQuery]);

  async function handleCopyBuildCmd(site: SoftwareListItemDTO) {
    if (!site.buildCommand) return;
    await navigator.clipboard.writeText(site.buildCommand);
    setCopiedRowId(site.id);
    showToast(`Copied build command for "${site.name}".`);
    setTimeout(() => setCopiedRowId(null), 1800);
  }

  async function handleEditFromRow(id: string) {
    const res = await fetch(`/api/software/${id}`);
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as { software: SoftwareDetailDTO };
      setEditingItem(json.software);
      setEditorOpen(true);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/software/${id}`, { method: "DELETE" });
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      setSlideoverOpen(false);
      setSelectedItem(null);
      await refreshList();
      showToast("Software asset deleted.");
    }
  }

  function handleSaved(saved: SoftwareDetailDTO, isEdit: boolean) {
    detailRequest.current?.abort();
    setDetailLoading(false);
    setEditorOpen(false);
    setEditingItem(null);
    setSelectedItem(saved);
    setSlideoverOpen(true);
    void refreshList();
    showToast(
      isEdit ? `Updated "${saved.name}".` : `Created "${saved.name}".`,
    );
  }

  async function handleRefreshItem(id: string) {
    await Promise.all([openDetailById(id), refreshList()]);
  }

  const hostingTabs: Array<{
    key: SoftwareHosting | "all";
    label: string;
    count: number;
  }> = [
    { key: "all", label: "All", count: data.counts.all },
    { key: "live", label: "Live", count: data.counts.live },
    {
      key: "company_server",
      label: "Company Server",
      count: data.counts.company_server,
    },
    { key: "localhost", label: "Localhost", count: data.counts.localhost },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-white/[0.08]">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Software &amp; Server Fleet • AES-256-GCM Vault
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Software Manager
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Internal apps, company server deployments, build commands, health/storage notes, databases, APIs, and encrypted credentials.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.healthSummary.issues > 0 && (
            <button
              type="button"
              onClick={() => setIssuesOnly((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {data.healthSummary.issues} Health Alerts
            </button>
          )}
          <button
            type="button"
            disabled={pinging}
            onClick={() => void handleCheckLiveStatus()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-100 dark:hover:bg-white/[0.1]"
          >
            <Activity className={cn("h-3.5 w-3.5 text-emerald-500", pinging && "animate-pulse")} />
            {pinging ? "Checking..." : "Check Live Status"}
          </button>
          <button
            type="button"
            data-testid="add-software-btn"
            onClick={() => {
              setEditingItem(null);
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
          >
            <Plus className="h-4 w-4" />
            Add Software
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-white p-1 dark:border-white/[0.08] dark:bg-[#111113]">
            {hostingTabs.map((t) => {
              const active = hostingFilter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setHostingFilter(t.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                    active
                      ? "bg-zinc-900 text-white dark:bg-white/12 dark:text-white"
                      : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200",
                  )}
                >
                  <span>{t.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                      active
                        ? "bg-white/15 text-white"
                        : "bg-zinc-100 text-zinc-500 dark:bg-white/[0.06] dark:text-zinc-400",
                    )}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIssuesOnly((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition",
              issuesOnly
                ? "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-400",
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Health Issues ({data.healthSummary.issues})
          </button>
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, IP, OS, stack, repo..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-100"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs dark:border-white/[0.08] dark:bg-[#111113]">
        {filteredItems.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-white/10 dark:bg-[#09090B]">
              <Package className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {data.counts.all === 0
                ? "No software assets tracked yet"
                : "No software matches your filters"}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
              Add applications deployed on Live cloud, Company Servers, or Localhost with one-click build commands and encrypted credentials.
            </p>
            {data.counts.all === 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setEditorOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              >
                <Plus className="h-3.5 w-3.5" />
                Add First Software
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-white/[0.08] dark:bg-white/[0.02] dark:text-zinc-400">
                  <th className="px-4 py-3">Software &amp; Version</th>
                  <th className="px-4 py-3">Hosting</th>
                  <th className="px-4 py-3">Server (IP / OS / Specs)</th>
                  <th className="px-4 py-3">Health</th>
                  <th className="px-4 py-3">Build Command</th>
                  <th className="px-4 py-3">Vault &amp; Repo</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                {filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => void openDetailById(item.id)}
                    className="group cursor-pointer transition hover:bg-zinc-50/90 dark:hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-zinc-900 group-hover:text-indigo-600 dark:text-zinc-100 dark:group-hover:text-indigo-400">
                            {item.name}
                          </span>
                          {item.version && (
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-white/10 dark:text-zinc-300">
                              v{item.version.replace(/^v/i, "")}
                            </span>
                          )}
                        </div>
                        <span className="mt-0.5 truncate font-mono text-[11px] text-zinc-400">
                          {item.domain || item.techStack || "—"}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <HostingBadge hosting={item.hosting} />
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="max-w-[210px] space-y-0.5">
                        <p className="truncate font-mono text-[11px] text-zinc-800 dark:text-zinc-200">
                          {item.serverIp || "No IP"}
                        </p>
                        <p className="truncate text-[11px] text-zinc-400">
                          {[item.serverOs, item.serverSpecs]
                            .filter(Boolean)
                            .join(" • ") || "—"}
                        </p>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <ServerHealthBadge health={item.serverHealthStatus} />
                        {liveStatusMap[item.id] && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                              liveStatusMap[item.id].online
                                ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                : "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300",
                            )}
                            title={`${liveStatusMap[item.id].latencyMs}ms`}
                          >
                            {liveStatusMap[item.id].label}
                          </span>
                        )}
                      </div>
                    </td>

                    <td
                      className="px-4 py-3.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.buildCommand ? (
                        <button
                          type="button"
                          onClick={() => void handleCopyBuildCmd(item)}
                          title={item.buildCommand}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] transition",
                            copiedRowId === item.id
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-300 dark:hover:bg-white/10",
                          )}
                        >
                          {copiedRowId === item.id ? (
                            <>
                              <Check className="h-3 w-3" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Terminal className="h-3 w-3 text-indigo-500" />
                              Copy Build
                              <Copy className="h-2.5 w-2.5 opacity-60" />
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.hasEncryptedSecrets && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-700 dark:text-indigo-300">
                            <Lock className="h-2.5 w-2.5" />
                            Vault
                          </span>
                        )}
                        <GithubVisibilityBadge
                          visibility={item.githubVisibility}
                        />
                        {item.customFieldCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300">
                            <Layers className="h-2.5 w-2.5" />
                            {item.customFieldCount}
                          </span>
                        )}
                      </div>
                    </td>

                    <td
                      className="px-4 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openDetailById(item.id)}
                          title="Inspect Software"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-400"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleEditFromRow(item.id)}
                          title="Edit Software"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-400"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete "${item.name}" and its encrypted configs?`,
                              )
                            ) {
                              void handleDelete(item.id);
                            }
                          }}
                          title="Delete Software"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {slideoverOpen && <SoftwareSlideover
        item={selectedItem}
        loading={detailLoading}
        open={slideoverOpen}
        onClose={() => {
          detailRequest.current?.abort();
          setDetailLoading(false);
          setSlideoverOpen(false);
          setSelectedItem(null);
        }}
        onEdit={(s) => {
          setEditingItem(s);
          setEditorOpen(true);
        }}
        onDelete={handleDelete}
        onRefresh={handleRefreshItem}
      />}

      {editorOpen && <SoftwareEditorDrawer
        open={editorOpen}
        editingItem={editingItem}
        onClose={() => {
          setEditorOpen(false);
          setEditingItem(null);
        }}
        onSaved={handleSaved}
      />}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-emerald-500/35 bg-zinc-950 px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
