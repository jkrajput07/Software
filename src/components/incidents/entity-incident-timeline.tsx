"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, CheckCircle2, Plus, Trash2 } from "lucide-react";
import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  type IncidentCategory,
  type IncidentEntityType,
  type IncidentLogDTO,
  type IncidentSeverity,
  type IncidentStatus,
} from "@/lib/incident-types";

const SEVERITY_BADGE: Record<IncidentSeverity, string> = {
  info: "bg-sky-500/15 text-sky-700 border-sky-500/30",
  low: "bg-slate-500/15 text-slate-700 border-slate-500/30",
  medium: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  high: "bg-orange-500/15 text-orange-700 border-orange-500/30",
  critical: "bg-rose-500/15 text-rose-700 border-rose-500/30",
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

interface EntityIncidentTimelineProps {
  entityType: Extract<IncidentEntityType, "website" | "software">;
  entityId: string;
  entityName: string;
}

export function EntityIncidentTimeline({
  entityType,
  entityId,
  entityName,
}: EntityIncidentTimelineProps) {
  const [items, setItems] = useState<IncidentLogDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<IncidentCategory>("maintenance");
  const [severity, setSeverity] = useState<IncidentSeverity>("info");
  const [status, setStatus] = useState<IncidentStatus>("resolved");
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/incidents?entityType=${entityType}&entityId=${encodeURIComponent(entityId)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setItems(data.incidents ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId]);

  useEffect(() => {
    setShowForm(false);
    load();
  }, [load]);

  async function handleSubmit(e: React.FormEvent) {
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
          entityType,
          entityId,
          entityName,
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
        setError(data.error || "Failed to log event");
        return;
      }
      setTitle("");
      setNotes("");
      setShowForm(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkResolved(id: string) {
    const res = await fetch(`/api/incidents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved", resolvedAt: Date.now() }),
    });
    if (res.ok) await load();
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/incidents/${id}`, { method: "DELETE" });
    if (res.ok) await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <Activity className="h-3.5 w-3.5 text-amber-400" />
            Incident &amp; Change Timeline
          </h4>
          <p className="text-xs text-[var(--text-muted)]">
            Record maintenance, SSL renewals, bug fixes, and outages.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? "Cancel" : "Log Event"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3"
        >
          {error && (
            <p className="rounded bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-400">
              {error}
            </p>
          )}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Event Title
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Renewed Let's Encrypt wildcard SSL"
              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as IncidentCategory)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {INCIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Severity
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as IncidentStatus)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {INCIDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Date
              </label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Root cause, actions taken, or verification notes..."
              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-2 text-xs text-[var(--text-primary)]"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Log Entry"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-[var(--text-muted)]">Loading timeline...</p>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
          No incidents or changes recorded for this {entityType} yet.
        </div>
      ) : (
        <div className="relative space-y-3 border-l border-[var(--border-subtle)] pl-4">
          {items.map((inc) => (
            <div
              key={inc.id}
              className="relative rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3"
            >
              <span className="absolute -left-[21px] top-4 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface)] bg-[var(--accent)]" />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_BADGE[inc.severity]}`}
                    >
                      {inc.severity}
                    </span>
                    <span className="rounded bg-slate-500/15 px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      {CATEGORY_LABEL[inc.category]}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {new Date(inc.occurredAt).toLocaleDateString()}
                    </span>
                    {inc.status !== "resolved" && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium uppercase text-amber-400">
                        {inc.status}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    {inc.title}
                  </p>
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
                      onClick={() => handleMarkResolved(inc.id)}
                      title="Mark resolved"
                      className="rounded p-1 text-emerald-400 hover:bg-emerald-500/10"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(inc.id)}
                    title="Delete log"
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
