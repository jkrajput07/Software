"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileCode2, History, Lock, Plus, Search, Trash2 } from "lucide-react";
import type {
  EnvConfigDetailDTO,
  EnvConfigEntityType,
  EnvConfigEnvironment,
  EnvConfigFormat,
  EnvConfigSummaryDTO,
} from "@/lib/env-config-types";
import {
  ENV_CONFIG_ENVIRONMENTS,
  ENV_CONFIG_FORMATS,
  inferConfigFormat,
} from "@/lib/env-config-types";
import { formatRelativeTime } from "@/lib/utils";
import { ConfigCodeViewer } from "./config-code-viewer";

export function EnvVaultManager() {
  const [configs, setConfigs] = useState<EnvConfigSummaryDTO[]>([]);
  const [selected, setSelected] = useState<EnvConfigDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [search, setSearch] = useState("");
  const [formatFilter, setFormatFilter] = useState<EnvConfigFormat | "all">("all");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filename, setFilename] = useState(".env");
  const [fileFormat, setFileFormat] = useState<EnvConfigFormat>("env");
  const [environment, setEnvironment] = useState<EnvConfigEnvironment>("production");
  const [entityType, setEntityType] = useState<EnvConfigEntityType>("standalone");
  const [entityName, setEntityName] = useState("");
  const [content, setContent] = useState("");
  const [notes, setNotes] = useState("");

  const fetchConfigs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (formatFilter !== "all") params.set("format", formatFilter);
      const res = await fetch(`/api/env-configs?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setConfigs(data.configs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, formatFilter]);

  useEffect(() => {
    const t = setTimeout(fetchConfigs, 150);
    return () => clearTimeout(t);
  }, [fetchConfigs]);

  async function selectConfig(id: string) {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/env-configs/${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelected(data.config);
      }
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!filename.trim() || !content.trim()) {
      setError("Filename and content are required.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/env-configs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType,
          entityName: entityName.trim() || null,
          filename: filename.trim(),
          fileFormat,
          environment,
          content,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save config");
        return;
      }
      setShowForm(false);
      setContent("");
      setNotes("");
      await fetchConfigs();
      setSelected(data.config);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/env-configs/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (selected?.id === id) setSelected(null);
      await fetchConfigs();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
            <Lock className="h-5 w-5 text-emerald-500" />
            .env &amp; Config Files Vault
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Unified AES-256-GCM encrypted snapshot manager for .env, appsettings.json, and nginx.conf files.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Cancel" : "New Config Snapshot"}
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
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Filename
              </label>
              <input
                value={filename}
                onChange={(e) => {
                  setFilename(e.target.value);
                  setFileFormat(inferConfigFormat(e.target.value));
                }}
                placeholder=".env"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Format
              </label>
              <select
                value={fileFormat}
                onChange={(e) => setFileFormat(e.target.value as EnvConfigFormat)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                {ENV_CONFIG_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Environment
              </label>
              <select
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as EnvConfigEnvironment)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                {ENV_CONFIG_ENVIRONMENTS.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                App / Server Label
              </label>
              <input
                value={entityName}
                onChange={(e) => {
                  setEntityName(e.target.value);
                  setEntityType("standalone");
                }}
                placeholder="e.g. Production Nginx"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Config Content
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={7}
              placeholder="Paste .env, appsettings.json, or nginx.conf..."
              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-3 font-mono text-xs text-[var(--text-primary)]"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Change note (optional)"
              className="flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Encrypting..." : "Save Snapshot"}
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
            placeholder="Search by filename, app name, or note..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
          />
        </div>
        <select
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value as EnvConfigFormat | "all")}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Formats</option>
          {ENV_CONFIG_FORMATS.map((f) => (
            <option key={f} value={f}>
              {f.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          {loading ? (
            <p className="text-xs text-[var(--text-muted)]">Loading snapshots...</p>
          ) : configs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
              No config snapshots found. Create one above or inside any Website / Software detail drawer.
            </div>
          ) : (
            configs.map((cfg) => (
              <div
                key={cfg.id}
                onClick={() => selectConfig(cfg.id)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 transition ${
                  selected?.id === cfg.id
                    ? "border-[var(--accent)] bg-[var(--accent)]/5"
                    : "border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileCode2 className="h-4 w-4 shrink-0 text-sky-400" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                        {cfg.filename}
                      </span>
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
                        v{cfg.version}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {cfg.entityName || cfg.entityType} · {cfg.environment} ·{" "}
                      {formatRelativeTime(cfg.updatedAt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(cfg.id);
                  }}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {loadingDetail ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 text-xs text-[var(--text-muted)]">
              Decrypting config snapshot...
            </div>
          ) : selected ? (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {selected.filename}{" "}
                    <span className="text-xs font-normal text-emerald-400">
                      v{selected.version}
                    </span>
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {selected.entityName || selected.entityType} · {selected.environment}
                    {selected.notes ? ` · ${selected.notes}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  {selected.versions.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => selectConfig(v.id)}
                      className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                        v.id === selected.id
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      v{v.version}
                    </button>
                  ))}
                </div>
              </div>
              <ConfigCodeViewer
                filename={selected.filename}
                format={selected.fileFormat}
                content={selected.content}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-10 text-center text-xs text-[var(--text-muted)]">
              Select a config snapshot on the left to inspect, switch versions, copy, or download.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
