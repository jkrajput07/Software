"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  Edit3,
  Plus,
  Search,
  Terminal,
  Trash2,
} from "lucide-react";
import {
  RUNBOOK_CATEGORIES,
  RUNBOOK_SEVERITIES,
  type RunbookCategory,
  type RunbookCommandBlock,
  type RunbookDTO,
  type RunbookSeverity,
} from "@/lib/runbook-types";
import { formatRelativeTime } from "@/lib/utils";

const SEVERITY_BADGE: Record<RunbookSeverity, string> = {
  routine: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  urgent: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  emergency: "bg-rose-500/15 text-rose-400 border-rose-500/30",
};

export function RunbookManager() {
  const [items, setItems] = useState<RunbookDTO[]>([]);
  const [selected, setSelected] = useState<RunbookDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<RunbookCategory | "all">("all");
  const [severityFilter, setSeverityFilter] = useState<RunbookSeverity | "all">("all");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<RunbookCategory>("recovery");
  const [severity, setSeverity] = useState<RunbookSeverity>("routine");
  const [summary, setSummary] = useState("");
  const [stepsMarkdown, setStepsMarkdown] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [commands, setCommands] = useState<RunbookCommandBlock[]>([
    { label: "", command: "", description: "" },
  ]);

  const fetchRunbooks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      if (severityFilter !== "all") params.set("severity", severityFilter);
      const res = await fetch(`/api/runbooks?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.runbooks ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, severityFilter]);

  useEffect(() => {
    const t = setTimeout(fetchRunbooks, 150);
    return () => clearTimeout(t);
  }, [fetchRunbooks]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setCategory("recovery");
    setSeverity("routine");
    setSummary("");
    setStepsMarkdown("");
    setTagsInput("");
    setCommands([{ label: "", command: "", description: "" }]);
    setError(null);
  }

  function startEdit(rb: RunbookDTO) {
    setEditingId(rb.id);
    setTitle(rb.title);
    setCategory(rb.category);
    setSeverity(rb.severity);
    setSummary(rb.summary ?? "");
    setStepsMarkdown(rb.stepsMarkdown);
    setTagsInput(rb.tags.join(", "));
    setCommands(
      rb.commands.length > 0
        ? rb.commands
        : [{ label: "", command: "", description: "" }],
    );
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }

    const cleanedCommands = commands.filter(
      (c) => c.label.trim() && c.command.trim(),
    );
    const tags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const url = editingId ? `/api/runbooks/${editingId}` : "/api/runbooks";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          severity,
          summary: summary.trim() || null,
          stepsMarkdown,
          commands: cleanedCommands,
          tags,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save runbook");
        return;
      }
      setShowForm(false);
      resetForm();
      await fetchRunbooks();
      setSelected(data.runbook);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/runbooks/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (selected?.id === id) setSelected(null);
      await fetchRunbooks();
    }
  }

  async function copyCommand(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
            <BookOpen className="h-5 w-5 text-sky-400" />
            Runbooks &amp; Emergency SOPs
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Searchable recovery procedures and terminal command blocks with one-click copy.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (showForm) {
              setShowForm(false);
              resetForm();
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Cancel" : "New Runbook"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4"
        >
          {error && (
            <p className="rounded bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="md:col-span-1">
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Runbook Title
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Nginx 502 Recovery SOP"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as RunbookCategory)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                {RUNBOOK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Severity
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as RunbookSeverity)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                {RUNBOOK_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Short summary (when to use this SOP)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Tags (comma-separated, e.g. nginx, ssl, postgres)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Procedure Steps
            </label>
            <textarea
              value={stepsMarkdown}
              onChange={(e) => setStepsMarkdown(e.target.value)}
              rows={5}
              placeholder="1. Check service status&#10;2. Inspect error logs&#10;3. Restart worker pool..."
              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Terminal Command Blocks (one-click copy)
              </label>
              <button
                type="button"
                onClick={() =>
                  setCommands((prev) => [
                    ...prev,
                    { label: "", command: "", description: "" },
                  ])
                }
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                + Add Command Block
              </button>
            </div>
            {commands.map((cmd, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-2.5 md:grid-cols-12"
              >
                <input
                  value={cmd.label}
                  onChange={(e) => {
                    const next = [...commands];
                    next[idx] = { ...next[idx], label: e.target.value };
                    setCommands(next);
                  }}
                  placeholder="Label (e.g. Reload Nginx)"
                  className="rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] md:col-span-4"
                />
                <input
                  value={cmd.command}
                  onChange={(e) => {
                    const next = [...commands];
                    next[idx] = { ...next[idx], command: e.target.value };
                    setCommands(next);
                  }}
                  placeholder="sudo nginx -t && sudo systemctl reload nginx"
                  className="rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] md:col-span-7"
                />
                <button
                  type="button"
                  onClick={() =>
                    setCommands((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="flex items-center justify-center rounded p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400 md:col-span-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving..." : editingId ? "Update Runbook" : "Create Runbook"}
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
            placeholder="Search runbooks, commands, or tags..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as RunbookCategory | "all")}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Categories</option>
          {RUNBOOK_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c.toUpperCase()}
            </option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as RunbookSeverity | "all")}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Severities</option>
          {RUNBOOK_SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          {loading ? (
            <p className="text-xs text-[var(--text-muted)]">Loading runbooks...</p>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
              No runbooks found. Create your first emergency SOP above.
            </div>
          ) : (
            items.map((rb) => (
              <div
                key={rb.id}
                onClick={() => setSelected(rb)}
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  selected?.id === rb.id
                    ? "border-[var(--accent)] bg-[var(--accent)]/5"
                    : "border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_BADGE[rb.severity]}`}
                      >
                        {rb.severity}
                      </span>
                      <span className="rounded bg-slate-500/15 px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                        {rb.category}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {rb.commands.length} cmd{rb.commands.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <h3 className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {rb.title}
                    </h3>
                    {rb.summary && (
                      <p className="line-clamp-2 text-[11px] text-[var(--text-muted)]">
                        {rb.summary}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {selected ? (
            <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_BADGE[selected.severity]}`}
                    >
                      {selected.severity}
                    </span>
                    <span className="rounded bg-slate-500/15 px-2 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                      {selected.category}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      Updated {formatRelativeTime(selected.updatedAt)}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    {selected.title}
                  </h2>
                  {selected.summary && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {selected.summary}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(selected)}
                    className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)]"
                    title="Edit runbook"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(selected.id)}
                    className="rounded p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                    title="Delete runbook"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {selected.stepsMarkdown && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Procedure Steps
                  </h3>
                  <div className="whitespace-pre-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5 text-xs leading-relaxed text-[var(--text-primary)]">
                    {selected.stepsMarkdown}
                  </div>
                </div>
              )}

              {selected.commands.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                    Terminal Commands
                  </h3>
                  {selected.commands.map((cmd, idx) => {
                    const key = `${selected.id}-${idx}`;
                    return (
                      <div
                        key={key}
                        className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-1.5">
                          <span className="text-xs font-medium text-slate-200">
                            {cmd.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyCommand(key, cmd.command)}
                            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                          >
                            {copiedKey === key ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedKey === key ? "Copied" : "Copy"}
                          </button>
                        </div>
                        <pre className="overflow-x-auto p-3 font-mono text-xs text-emerald-300">
                          {cmd.command}
                        </pre>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-10 text-center text-xs text-[var(--text-muted)]">
              Select a runbook on the left to view steps and copy terminal commands.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
