"use client";

import dynamic from "next/dynamic";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Cloud,
  Edit3,
  ExternalLink,
  Eye,
  Globe,
  Layers,
  Lock,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { HealthPingResult } from "@/lib/health-ping";
import type { ListWebsitesResult } from "@/lib/websites-service";
import type {
  WebsiteDetailDTO,
  WebsiteListItemDTO,
  WebsiteStatus,
} from "@/lib/website-types";
import { cn } from "@/lib/utils";
import {
  ExpiryBadge,
  GithubVisibilityBadge,
  WebsiteStatusBadge,
} from "./badges";
const WebsiteSlideover = dynamic(() => import("./website-slideover").then(m => m.WebsiteSlideover));
const WebsiteEditorDrawer = dynamic(() => import("./website-editor-drawer").then(m => m.WebsiteEditorDrawer));

interface WebsitesManagerProps {
  initialData: ListWebsitesResult;
}

export function WebsitesManager({ initialData }: WebsitesManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState<ListWebsitesResult>(initialData);
  const [statusFilter, setStatusFilter] = useState<WebsiteStatus | "all">("all");
  const [alertOnly, setAlertOnly] = useState(
    searchParams.get("alerts") === "1",
  );
  const [searchQuery, setSearchQuery] = useState("");

  // Slide-over Detail state
  const [slideoverOpen, setSlideoverOpen] = useState(false);
  const [selectedWebsite, setSelectedWebsite] =
    useState<WebsiteDetailDTO | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Create / Edit Drawer state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingWebsite, setEditingWebsite] =
    useState<WebsiteDetailDTO | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [pinging, setPinging] = useState(false);
  const [liveStatusMap, setLiveStatusMap] = useState<Record<string, HealthPingResult>>({});

  async function handleCheckLiveStatus() {
    setPinging(true);
    try {
      const res = await fetch("/api/health-ping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "websites" }),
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
    const res = await fetch("/api/websites");
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as ListWebsitesResult;
      setData(json);
    }
  }, [router]);

  const detailRequest = useRef<AbortController | null>(null);
  useEffect(() => () => detailRequest.current?.abort(), []);

  const openDetailById = useCallback(
    async (id: string) => {
      detailRequest.current?.abort();
      const controller = new AbortController();
      detailRequest.current = controller;
      setSelectedWebsite(null);
      setSlideoverOpen(true);
      setDetailLoading(true);
      try {
        const res = await fetch(`/api/websites/${encodeURIComponent(id)}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (res.status === 401) {
          router.push("/login?reason=locked");
          return;
        }
        if (res.ok) {
          const json = (await res.json()) as { website: WebsiteDetailDTO };
          if (!controller.signal.aborted) setSelectedWebsite(json.website);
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

  // Deep-link support from Ctrl+K or Dashboard Expiry Alerts (?select=<id> or ?alerts=1)
  useEffect(() => {
    const selectId = searchParams.get("select");
    if (selectId) {
      void openDetailById(selectId);
    }
    if (searchParams.get("alerts") === "1") {
      setAlertOnly(true);
    }
  }, [searchParams, openDetailById]);

  const filteredItems = useMemo<WebsiteListItemDTO[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.items.filter((site) => {
      if (statusFilter !== "all" && site.status !== statusFilter) return false;
      if (alertOnly) {
        const hasAlert =
          ["expired", "critical", "warning"].includes(
            site.domainExpiry.severity,
          ) ||
          ["expired", "critical", "warning"].includes(site.sslExpiry.severity);
        if (!hasAlert) return false;
      }
      if (q) {
        const haystack = [
          site.name,
          site.url,
          site.techStack,
          site.primaryEmail,
          site.cloudflareTunnelId,
          site.githubRepo,
          site.hostingProvider,
          site.registrar,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [data.items, statusFilter, alertOnly, searchQuery]);

  async function handleEditFromRow(id: string) {
    const res = await fetch(`/api/websites/${id}`);
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as { website: WebsiteDetailDTO };
      setEditingWebsite(json.website);
      setEditorOpen(true);
    }
  }

  async function handleDeleteWebsite(id: string) {
    const res = await fetch(`/api/websites/${id}`, { method: "DELETE" });
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      setSlideoverOpen(false);
      setSelectedWebsite(null);
      await refreshList();
      showToast("Website deleted from encrypted vault.");
    }
  }

  function handleSaved(saved: WebsiteDetailDTO, isEdit: boolean) {
    detailRequest.current?.abort();
    setDetailLoading(false);
    setEditorOpen(false);
    setEditingWebsite(null);
    setSelectedWebsite(saved);
    setSlideoverOpen(true);
    void refreshList();
    showToast(
      isEdit
        ? `Updated "${saved.name}" (AES-256 re-encrypted).`
        : `Created "${saved.name}" with encrypted credentials.`,
    );
  }

  async function handleRefreshWebsite(id: string) {
    await Promise.all([openDetailById(id), refreshList()]);
  }

  const statusTabs: Array<{
    key: WebsiteStatus | "all";
    label: string;
    count: number;
  }> = [
    { key: "all", label: "All", count: data.counts.all },
    { key: "live", label: "Live", count: data.counts.live },
    { key: "staging", label: "Staging", count: data.counts.staging },
    { key: "localhost", label: "Localhost", count: data.counts.localhost },
  ];

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-indigo-600">
            Websites Control Plane • AES-256-GCM Vault
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
            Websites Manager
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Domains, infrastructure credentials, Cloudflare Tunnels, Graph/SMTP mail relays, GitHub links, expiry alerts, and custom secret fields.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.expirySummary.expiredCount > 0 && (
            <button
              type="button"
              onClick={() => setAlertOnly((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/12 px-3 py-1 text-xs font-medium text-red-700 transition hover:bg-red-500/20"
            >
              <AlertOctagon className="h-3.5 w-3.5" />
              {data.expirySummary.expiredCount} Expired
            </button>
          )}
          {data.expirySummary.expiringSoonCount > 0 && (
            <button
              type="button"
              onClick={() => setAlertOnly((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1 text-xs font-medium text-amber-700 transition hover:bg-amber-500/20"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {data.expirySummary.expiringSoonCount} Expiring Soon
            </button>
          )}

          <button
            type="button"
            disabled={pinging}
            onClick={() => void handleCheckLiveStatus()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 disabled:opacity-50"
          >
            <Activity className={cn("h-3.5 w-3.5 text-emerald-500", pinging && "animate-pulse")} />
            {pinging ? "Checking..." : "Check Live Status"}
          </button>

          <button
            type="button"
            data-testid="add-website-btn"
            onClick={() => {
              setEditingWebsite(null);
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Website
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter Tabs */}
          <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-white p-1">
            {statusTabs.map((t) => {
              const active = statusFilter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusFilter(t.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                    active
                      ? "bg-indigo-600 text-white"
                      : "text-zinc-600 hover:text-zinc-950",
                  )}
                >
                  <span>{t.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                      active
                        ? "bg-white/15 text-white"
                        : "bg-zinc-100 text-zinc-500",
                    )}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Alerts Filter Toggle */}
          <button
            type="button"
            onClick={() => setAlertOnly((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition",
              alertOnly
                ? "border-amber-500/50 bg-amber-500/15 text-amber-700"
                : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50",
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Expiry Alerts ({data.expirySummary.totalAlerts})
          </button>
        </div>

        {/* Search Box */}
        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by name, domain, stack, email, tunnel..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Websites Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs">
        {filteredItems.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500">
              <Globe className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900">
              {data.counts.all === 0
                ? "No websites tracked yet"
                : "No websites match your active filters"}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500">
              {data.counts.all === 0
                ? "Add your first production, staging, or localhost website to store encrypted credentials, Cloudflare Tunnel config, GitHub links, and expiry alerts."
                : "Try clearing the search query, switching status tabs, or disabling the Expiry Alerts filter."}
            </p>
            {data.counts.all === 0 ? (
              <button
                type="button"
                onClick={() => {
                  setEditingWebsite(null);
                  setEditorOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add First Website
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setAlertOnly(false);
                  setSearchQuery("");
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="px-4 py-3">Website & Domain</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tech Stack & Email</th>
                  <th className="px-4 py-3">Domain Expiry</th>
                  <th className="px-4 py-3">API / SSL Expiry</th>
                  <th className="px-4 py-3">Vault & Infra</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredItems.map((site) => {
                  const href = /^https?:\/\//i.test(site.url)
                    ? site.url
                    : `https://${site.url}`;
                  return (
                    <tr
                      key={site.id}
                      onClick={() => void openDetailById(site.id)}
                      className="group cursor-pointer transition hover:bg-zinc-50/90"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-semibold text-zinc-900 group-hover:text-indigo-600">
                            {site.name}
                          </span>
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="mt-0.5 inline-flex w-fit items-center gap-1 font-mono text-[11px] text-zinc-500 hover:text-indigo-600 hover:underline"
                          >
                            {site.url}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          <WebsiteStatusBadge status={site.status} />
                          {liveStatusMap[site.id] && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                                liveStatusMap[site.id].online
                                  ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700"
                                  : "border-rose-500/35 bg-rose-500/12 text-rose-700",
                              )}
                              title={`${liveStatusMap[site.id].latencyMs}ms`}
                            >
                              {liveStatusMap[site.id].label}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="max-w-[210px] space-y-0.5">
                          <p className="truncate font-medium text-zinc-700">
                            {site.techStack || "—"}
                          </p>
                          <p className="truncate font-mono text-[11px] text-zinc-400">
                            {site.primaryEmail || "No email set"}
                          </p>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <ExpiryBadge evaluation={site.domainExpiry} compact />
                      </td>

                      <td className="px-4 py-3.5">
                        <ExpiryBadge evaluation={site.sslExpiry} compact />
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {site.hasEncryptedSecrets && (
                            <span
                              title="AES-256-GCM encrypted credentials stored"
                              className="inline-flex items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-700"
                            >
                              <Lock className="h-2.5 w-2.5" />
                              Vault
                            </span>
                          )}
                          {site.cloudflareTunnelId && (
                            <span
                              title={`Cloudflare Tunnel: ${site.cloudflareTunnelId}`}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-700"
                            >
                              <Cloud className="h-2.5 w-2.5" />
                              CF
                            </span>
                          )}
                          <GithubVisibilityBadge
                            visibility={site.githubVisibility}
                          />
                          {site.customFieldCount > 0 && (
                            <span
                              title={`${site.customFieldCount} custom fields`}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600"
                            >
                              <Layers className="h-2.5 w-2.5" />
                              {site.customFieldCount}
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
                            onClick={() => void openDetailById(site.id)}
                            title="View Details & Secrets"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleEditFromRow(site.id)}
                            title="Edit Website"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Delete "${site.name}" and its encrypted secrets?`,
                                )
                              ) {
                                void handleDeleteWebsite(site.id);
                              }
                            }}
                            title="Delete Website"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Slide-over Detail View */}
      {slideoverOpen && <WebsiteSlideover
        website={selectedWebsite}
        loading={detailLoading}
        open={slideoverOpen}
        onClose={() => {
          detailRequest.current?.abort();
          setDetailLoading(false);
          setSlideoverOpen(false);
          setSelectedWebsite(null);
        }}
        onEdit={(w) => {
          setEditingWebsite(w);
          setEditorOpen(true);
        }}
        onDelete={handleDeleteWebsite}
        onRefreshWebsite={handleRefreshWebsite}
      />}

      {/* Full Create / Edit Drawer */}
      {editorOpen && <WebsiteEditorDrawer
        open={editorOpen}
        editingWebsite={editingWebsite}
        onClose={() => {
          setEditorOpen(false);
          setEditingWebsite(null);
        }}
        onSaved={handleSaved}
      />}

      {/* Ephemeral feedback toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-emerald-500/35 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
