"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Cloud,
  Database,
  Globe,
  Mail,
  Network,
  Package,
  Plus,
  Server,
  Trash2,
} from "lucide-react";
import {
  DEPENDENCY_CRITICALITIES,
  DEPENDENCY_TYPE_LABELS,
  DEPENDENCY_TYPES,
  type DependencyCriticality,
  type DependencyDTO,
  type DependencySourceType,
  type DependencyType,
  type ImpactResourceNode,
} from "@/lib/dependency-types";

interface AssetOption {
  id: string;
  name: string;
}

const CRIT_BADGE: Record<DependencyCriticality, string> = {
  low: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  medium: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  high: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  critical: "bg-rose-500/15 text-rose-400 border-rose-500/30",
};

function resourceIcon(type: DependencyType) {
  switch (type) {
    case "database":
      return Database;
    case "dns":
      return Cloud;
    case "calls_api":
      return Mail;
    case "hosts":
      return Server;
    default:
      return Network;
  }
}

export function DependencyMapManager() {
  const [deps, setDeps] = useState<DependencyDTO[]>([]);
  const [impactNodes, setImpactNodes] = useState<ImpactResourceNode[]>([]);
  const [websites, setWebsites] = useState<AssetOption[]>([]);
  const [softwareList, setSoftwareList] = useState<AssetOption[]>([]);
  const [selectedTargetKey, setSelectedTargetKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [sourceType, setSourceType] = useState<DependencySourceType>("website");
  const [sourceId, setSourceId] = useState("");
  const [dependencyType, setDependencyType] = useState<DependencyType>("database");
  const [targetName, setTargetName] = useState("");
  const [criticality, setCriticality] = useState<DependencyCriticality>("high");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dependencies");
      if (res.ok) {
        const data = await res.json();
        setDeps(data.dependencies ?? []);
        setImpactNodes(data.impactNodes ?? []);
        setWebsites(data.websites ?? []);
        setSoftwareList(data.software ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sourceOptions = sourceType === "website" ? websites : softwareList;

  const selectedImpact = useMemo(
    () => impactNodes.find((n) => n.targetKey === selectedTargetKey) ?? impactNodes[0] ?? null,
    [impactNodes, selectedTargetKey],
  );

  // Build unique left-side source nodes for the visual graph
  const sourceNodes = useMemo(() => {
    const map = new Map<string, { key: string; name: string; type: DependencySourceType }>();
    for (const d of deps) {
      const key = `${d.sourceType}:${d.sourceId}`;
      if (!map.has(key)) {
        map.set(key, { key, name: d.sourceName, type: d.sourceType });
      }
    }
    return Array.from(map.values());
  }, [deps]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!sourceId || !targetName.trim()) {
      setError("Please select a source asset and enter a shared resource name.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/dependencies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType,
          sourceId,
          targetType: "external",
          targetId: targetName.trim(),
          dependencyType,
          criticality,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to link dependency");
        return;
      }
      setTargetName("");
      setNotes("");
      setShowForm(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/dependencies/${id}`, { method: "DELETE" });
    if (res.ok) await load();
  }

  // Visual SVG graph geometry
  const rowHeight = 52;
  const maxRows = Math.max(sourceNodes.length, impactNodes.length, 1);
  const svgHeight = Math.max(180, maxRows * rowHeight + 24);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
            <Network className="h-5 w-5 text-indigo-400" />
            Dependency Map &amp; Impact View
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Link websites and software to shared Servers, Databases, Cloudflare Tunnels, and SMTP/Graph APIs to visualize blast radius.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Cancel" : "Link Dependency"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4"
        >
          {error && (
            <p className="rounded bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Source Type
              </label>
              <select
                value={sourceType}
                onChange={(e) => {
                  setSourceType(e.target.value as DependencySourceType);
                  setSourceId("");
                }}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="website">Website</option>
                <option value="software">Software</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Source Asset
              </label>
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="">Select {sourceType}...</option>
                {sourceOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Resource Category
              </label>
              <select
                value={dependencyType}
                onChange={(e) => setDependencyType(e.target.value as DependencyType)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                {DEPENDENCY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {DEPENDENCY_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Shared Resource Name
              </label>
              <input
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder="e.g. Prod Postgres / CF Tunnel 01 / Graph SMTP"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Criticality
              </label>
              <select
                value={criticality}
                onChange={(e) => setCriticality(e.target.value as DependencyCriticality)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                {DEPENDENCY_CRITICALITIES.map((c) => (
                  <option key={c} value={c}>
                    {c.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional impact note (e.g. Login and email alerts stop working)"
              className="flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Linking..." : "Save Link"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-[var(--text-muted)]">Loading dependency map...</p>
      ) : deps.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-10 text-center text-xs text-[var(--text-muted)]">
          No dependencies linked yet. Click <strong>Link Dependency</strong> to map websites and software to shared servers, databases, tunnels, or SMTP/Graph APIs.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Visual Dependency Graph */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Visual Dependency Graph
              </h2>
              <span className="text-[11px] text-[var(--text-muted)]">
                Click a shared resource on the right to simulate outage impact
              </span>
            </div>
            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 680 ${svgHeight}`}
                className="w-full min-w-[540px]"
              >
                {/* Edges */}
                {deps.map((d) => {
                  const sIdx = sourceNodes.findIndex(
                    (s) => s.key === `${d.sourceType}:${d.sourceId}`,
                  );
                  const tIdx = impactNodes.findIndex(
                    (t) => t.targetKey === `${d.targetType}:${d.targetId}`,
                  );
                  if (sIdx < 0 || tIdx < 0) return null;
                  const y1 = 28 + sIdx * rowHeight;
                  const y2 = 28 + tIdx * rowHeight;
                  const isHighlighted =
                    selectedImpact?.targetKey === `${d.targetType}:${d.targetId}`;
                  return (
                    <path
                      key={d.id}
                      d={`M 230 ${y1} C 330 ${y1}, 350 ${y2}, 450 ${y2}`}
                      fill="none"
                      stroke={isHighlighted ? "#f43f5e" : "#64748b"}
                      strokeOpacity={isHighlighted ? 0.9 : 0.35}
                      strokeWidth={isHighlighted ? 2.5 : 1.5}
                    />
                  );
                })}

                {/* Left column: Websites & Software */}
                {sourceNodes.map((s, idx) => {
                  const y = 10 + idx * rowHeight;
                  const impacted = selectedImpact?.impactedAssets.some(
                    (a) => `${a.sourceType}:${a.sourceId}` === s.key,
                  );
                  return (
                    <g key={s.key}>
                      <rect
                        x={10}
                        y={y}
                        width={220}
                        height={36}
                        rx={8}
                        fill={impacted ? "rgba(244,63,94,0.14)" : "rgba(148,163,184,0.08)"}
                        stroke={impacted ? "#f43f5e" : "rgba(148,163,184,0.3)"}
                        strokeWidth={1.2}
                      />
                      <text
                        x={24}
                        y={y + 22}
                        fontSize="11"
                        fontWeight="600"
                        fill="currentColor"
                        className="fill-[var(--text-primary)]"
                      >
                        {s.name.length > 26 ? `${s.name.slice(0, 25)}…` : s.name}
                      </text>
                    </g>
                  );
                })}

                {/* Right column: Shared Resources */}
                {impactNodes.map((t, idx) => {
                  const y = 10 + idx * rowHeight;
                  const active = selectedImpact?.targetKey === t.targetKey;
                  return (
                    <g
                      key={t.targetKey}
                      onClick={() => setSelectedTargetKey(t.targetKey)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={450}
                        y={y}
                        width={220}
                        height={36}
                        rx={8}
                        fill={active ? "rgba(99,102,241,0.2)" : "rgba(148,163,184,0.08)"}
                        stroke={active ? "#6366f1" : "rgba(148,163,184,0.3)"}
                        strokeWidth={active ? 1.8 : 1.2}
                      />
                      <text
                        x={464}
                        y={y + 22}
                        fontSize="11"
                        fontWeight="600"
                        className="fill-[var(--text-primary)]"
                      >
                        {t.targetName.length > 22
                          ? `${t.targetName.slice(0, 21)}…`
                          : t.targetName}
                      </text>
                      <text
                        x={658}
                        y={y + 22}
                        textAnchor="end"
                        fontSize="10"
                        fontWeight="700"
                        className="fill-rose-400"
                      >
                        {t.impactedCount}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Impact View */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 lg:col-span-5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Outage Impact Simulation
              </h2>
            </div>

            {selectedImpact && (
              <div className="space-y-3">
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      If &ldquo;{selectedImpact.targetName}&rdquo; goes down:
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${CRIT_BADGE[selectedImpact.highestCriticality]}`}
                    >
                      {selectedImpact.impactedCount} impacted
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Shared resource type:{" "}
                    {selectedImpact.dependencyTypes
                      .map((t) => DEPENDENCY_TYPE_LABELS[t])
                      .join(", ")}
                  </p>
                </div>

                <div className="space-y-2">
                  {selectedImpact.impactedAssets.map((asset) => {
                    const ResIcon = resourceIcon(asset.dependencyType);
                    return (
                      <div
                        key={asset.dependencyId}
                        className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-2.5"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {asset.sourceType === "website" ? (
                            <Globe className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                          ) : (
                            <Package className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                {asset.sourceName}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${CRIT_BADGE[asset.criticality]}`}
                              >
                                {asset.criticality}
                              </span>
                            </div>
                            <p className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                              <ResIcon className="h-3 w-3" />
                              {DEPENDENCY_TYPE_LABELS[asset.dependencyType]}
                              {asset.notes ? ` · ${asset.notes}` : ""}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelete(asset.dependencyId)}
                          title="Remove dependency link"
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
