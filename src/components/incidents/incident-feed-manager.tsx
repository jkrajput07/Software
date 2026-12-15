"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, CheckCircle2, Plus, Search, Trash2 } from "lucide-react";
import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  type IncidentCategory,
  type IncidentLogDTO,
  type IncidentSeverity,
  type IncidentStatus,
} from "@/lib/incident-types";

const SEVERITY_BADGE: Record<IncidentSeverity, string> = {
  info: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  low: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  medium: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  high: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  critical: "bg-rose-500/15 text-rose-400 border-rose-500/30",
};

const CATEGORY_LABEL: Record<IncidentCategory, string> = {
  maintenance: "Maintenance",
  ssl_renewal: "SSL Renewal",
  bug_fix: "Bug Fix",
  outage: "Outage",
  deployment: "Deployment",
  security: "Security",
  other: "Other",
};

export function IncidentFeedManager() {
  const [items, setItems] = useState<IncidentLogDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState<IncidentSeverity | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<IncidentCategory | "all">("all");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [entityName, setEntityName] = useState("");
  const [category, setCategory] = useState<IncidentCategory>("maintenance");
  const [severity, setSeverity] = useState<IncidentSeverity>("info");
  const [status, setStatus] = useState<IncidentStatus>("resolved");
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");

  const fetchFeed = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (severityFilter !== "all") params.set("severity", severityFilter);
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      const res = await fetch(`/api/incidents?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.incidents ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, severityFilter, categoryFilter]);

  useEffect(() => {
    const t = setTimeout(fetchFeed, 150);
    return () => clearTimeout(t);
  }, [fetchFeed]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    setSaving(true);
    try {
      const occurredAt = dateStr ? new Date(`${dateStr}T12:00:00`).getTime() : Date.now();
      const res = await fetch("/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: "global",
          entityName: entityName.trim() || "Global Infrastructure",
          title: title.trim(),
          category,
          severity,
          status,
          occurredAt,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to log incident");
        return;
      }
      setTitle("");
      setEntityName("");
      setNotes("");
      setShowForm(false);
      await fetchFeed();
    } finally {
      setSaving(false);
    }
  }

  async function handleResolve(id: string) {
    const res = await fetch(`/api/incidents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved", resolvedAt: Date.now() }),
    });
    if (res.ok) await fetchFeed();
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/incidents/${id}`, { method: "DELETE" });
    if (res.ok) await fetchFeed();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
            <Activity className="h-5 w-5 text-amber-400" />
            Incident &amp; Change Log
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Global operational timeline for maintenance, SSL renewals, bug fixes, and outages.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Cancel" : "Log Incident / Change"}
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
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Event Title
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Database failover maintenance"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                System / Service
              </label>
              <input
                value={entityName}
                onChange={(e) => setEntityName(e.target.value)}
                placeholder="e.g. Main API Cluster"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as IncidentCategory)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {INCIDENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {INCIDENT_SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s.toUpperCase()}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as IncidentStatus)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {INCIDENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Details, root cause, or follow-up notes..."
            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-xs text-[var(--text-primary)]"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Record Event"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search incidents, systems, or notes..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as IncidentCategory | "all")}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Categories</option>
          {INCIDENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as IncidentSeverity | "all")}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Severities</option>
          {INCIDENT_SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="text-xs text-[var(--text-muted)]">Loading feed...</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-10 text-center text-xs text-[var(--text-muted)]">
          No incidents or changes logged yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((inc) => (
            <div
              key={inc.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_BADGE[inc.severity]}`}
                    >
                      {inc.severity}
                    </span>
                    <span className="rounded bg-slate-500/15 px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      {CATEGORY_LABEL[inc.category]}
                    </span>
                    <span className="rounded bg-[var(--surface)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                      {inc.entityName || inc.entityType}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {new Date(inc.occurredAt).toLocaleDateString()}
                    </span>
                    {inc.status !== "resolved" && (
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-400">
                        {inc.status}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {inc.title}
                  </h3>
                  {inc.notes && (
                    <p className="whitespace-pre-wrap text-xs text-[var(--text-secondary)]">
                      {inc.notes}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {inc.status !== "resolved" && (
                    <button
                      type="button"
                      onClick={() => handleResolve(inc.id)}
                      title="Mark resolved"
                      className="rounded p-1.5 text-emerald-400 hover:bg-emerald-500/10"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(inc.id)}
                    title="Delete entry"
                    className="rounded p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
