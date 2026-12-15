"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileCode2, History, Lock, Plus, Trash2 } from "lucide-react";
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

interface EntityEnvVaultPanelProps {
  entityType: Extract<EnvConfigEntityType, "website" | "software">;
  entityId: string;
  entityName: string;
}

export function EntityEnvVaultPanel({
  entityType,
  entityId,
  entityName,
}: EntityEnvVaultPanelProps) {
  const [configs, setConfigs] = useState<EnvConfigSummaryDTO[]>([]);
  const [selected, setSelected] = useState<EnvConfigDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filename, setFilename] = useState(".env");
  const [fileFormat, setFileFormat] = useState<EnvConfigFormat>("env");
  const [environment, setEnvironment] = useState<EnvConfigEnvironment>("production");
  const [content, setContent] = useState("");
  const [notes, setNotes] = useState("");

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/env-configs?entityType=${entityType}&entityId=${encodeURIComponent(entityId)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setConfigs(data.configs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId]);

  useEffect(() => {
    setSelected(null);
    setShowForm(false);
    loadList();
  }, [loadList]);

  async function loadDetail(id: string) {
    setLoadingDetail(true);
    setError(null);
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

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!filename.trim() || !content.trim()) {
      setError("Filename and config content are required.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/env-configs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType,
          entityId,
          entityName,
          filename: filename.trim(),
          fileFormat,
          environment,
          content,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save snapshot");
        return;
      }
      setShowForm(false);
      setContent("");
      setNotes("");
      await loadList();
      setSelected(data.config);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/env-configs/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (selected?.id === id) setSelected(null);
      await loadList();
    }
  }

  function startNewVersionFromSelected() {
    if (!selected) return;
    setFilename(selected.filename);
    setFileFormat(selected.fileFormat);
    setEnvironment(selected.environment);
    setContent(selected.content);
    setNotes("");
    setShowForm(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <Lock className="h-3.5 w-3.5 text-emerald-500" />
            Encrypted Config Snapshots
          </h4>
          <p className="text-xs text-[var(--text-muted)]">
            Store versioned .env, appsettings.json, and nginx.conf files encrypted with AES-256-GCM.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? "Cancel" : "New Snapshot"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3"
        >
          {error && (
            <p className="rounded bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-400">
              {error}
            </p>
          )}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Filename
              </label>
              <input
                value={filename}
                onChange={(e) => {
                  setFilename(e.target.value);
                  setFileFormat(inferConfigFormat(e.target.value));
                }}
                placeholder=".env / appsettings.json / nginx.conf"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Format
              </label>
              <select
                value={fileFormat}
                onChange={(e) => setFileFormat(e.target.value as EnvConfigFormat)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {ENV_CONFIG_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Environment
              </label>
              <select
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as EnvConfigEnvironment)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {ENV_CONFIG_ENVIRONMENTS.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Config Content (encrypted at rest)
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={6}
              placeholder="DATABASE_URL=postgres://...\nAPI_KEY=sk_live_..."
              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-2.5 font-mono text-xs text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Change Note (optional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Rotated Stripe webhook secret"
              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Encrypting..." : "Save Encrypted Snapshot"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-[var(--text-muted)]">Loading config snapshots...</p>
      ) : configs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
          No config snapshots saved for this {entityType} yet.
        </div>
      ) : (
        <div className="space-y-2">
          {configs.map((cfg) => (
            <div
              key={cfg.id}
              onClick={() => loadDetail(cfg.id)}
              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition ${
                selected?.id === cfg.id
                  ? "border-[var(--accent)] bg-[var(--accent)]/5"
                  : "border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileCode2 className="h-4 w-4 shrink-0 text-sky-400" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                      {cfg.filename}
                    </span>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
                      v{cfg.version}
                    </span>
                    <span className="rounded bg-slate-500/15 px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                      {cfg.environment}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {cfg.notes || `Updated ${formatRelativeTime(cfg.updatedAt)}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(cfg.id);
                }}
                title="Delete snapshot"
                className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {loadingDetail && (
        <p className="text-xs text-[var(--text-muted)]">Decrypting snapshot...</p>
      )}

      {selected && !loadingDetail && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <History className="h-3.5 w-3.5" />
              <span>Version History:</span>
              <div className="flex flex-wrap gap-1">
                {selected.versions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => loadDetail(v.id)}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                      v.id === selected.id
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    v{v.version}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={startNewVersionFromSelected}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              + Save New Version
            </button>
          </div>

          <ConfigCodeViewer
            filename={selected.filename}
            format={selected.fileFormat}
            content={selected.content}
          />
        </div>
      )}
    </div>
  );
}
