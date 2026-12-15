"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  Database,
  Eye,
  EyeOff,
  GitBranch,
  Layers,
  Lock,
  Mail,
  Package,
  Plus,
  RefreshCw,
  Save,
  Server,
  Terminal,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import {
  emptySoftwareForm,
  type ServerHealthStatus,
  type SoftwareDetailDTO,
  type SoftwareHosting,
  type SoftwareMutationInput,
} from "@/lib/software-types";
import type {
  GithubVisibility,
  MailMode,
  WebsiteCustomFieldType,
} from "@/lib/website-types";
import { cn } from "@/lib/utils";

interface SoftwareEditorDrawerProps {
  open: boolean;
  editingItem: SoftwareDetailDTO | null;
  onClose: () => void;
  onSaved: (saved: SoftwareDetailDTO, isEdit: boolean) => void;
}

const inputCls =
  "w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100";
const labelCls = "block text-[11px] font-medium text-zinc-600 dark:text-zinc-400";

function genSecret(length = 20): string {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function SecretInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative flex items-center gap-1">
      <div className="relative flex-1">
        <input
          type={show ? "text" : "password"}
          autoComplete="new-password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn(inputCls, "pr-8 font-mono")}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? "Hide secret" : "Show secret"}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
        >
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          onChange(genSecret(20));
          setShow(true);
        }}
        title="Generate random secret"
        className="inline-flex h-[34px] shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white px-2 text-zinc-500 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-400"
      >
        <RefreshCw className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function detailToForm(s: SoftwareDetailDTO): SoftwareMutationInput {
  return {
    name: s.name,
    version: s.version,
    hosting: s.hosting,
    domain: s.domain,
    techStack: s.techStack,
    serverDetails: { ...s.serverDetails },
    dbConfig: { ...s.dbConfig },
    apisConfig: { ...s.apisConfig },
    mailConfig: { ...s.mailConfig },
    githubConfig: { ...s.githubConfig },
    buildCommand: s.buildCommand,
    serverHealthStatus: s.serverHealthStatus,
    serverHealthNotes: s.serverHealthNotes,
    notes: s.notes,
    customFields: s.customFields.map((cf, i) => ({
      id: cf.id,
      fieldName: cf.fieldName,
      fieldType: cf.fieldType,
      isEncrypted: cf.isEncrypted,
      value: cf.value,
      sortOrder: i,
    })),
  };
}

export function SoftwareEditorDrawer({
  open,
  editingItem,
  onClose,
  onSaved,
}: SoftwareEditorDrawerProps) {
  const isEdit = Boolean(editingItem);
  const [form, setForm] = useState<SoftwareMutationInput>(emptySoftwareForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(editingItem ? detailToForm(editingItem) : emptySoftwareForm());
  }, [open, editingItem]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) {
      setError("Software Name is required.");
      return;
    }

    const cleanedCustomFields = form.customFields
      .filter((f) => f.fieldName.trim().length > 0)
      .map((f, i) => ({ ...f, sortOrder: i }));

    setSaving(true);
    try {
      const endpoint = editingItem
        ? `/api/software/${editingItem.id}`
        : "/api/software";
      const method = editingItem ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, customFields: cleanedCustomFields }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save software.");
        return;
      }
      onSaved(data.software, isEdit);
    } catch {
      setError("Network error while saving software.");
    } finally {
      setSaving(false);
    }
  }

  function addCustomFieldRow() {
    setForm((prev) => ({
      ...prev,
      customFields: [
        ...prev.customFields,
        {
          fieldName: "",
          fieldType: "text",
          isEncrypted: false,
          value: "",
          sortOrder: prev.customFields.length,
        },
      ],
    }));
  }

  function updateCustomFieldRow(
    idx: number,
    patch: Partial<SoftwareMutationInput["customFields"][number]>,
  ) {
    setForm((prev) => ({
      ...prev,
      customFields: prev.customFields.map((item, i) =>
        i === idx ? { ...item, ...patch } : item,
      ),
    }));
  }

  function removeCustomFieldRow(idx: number) {
    setForm((prev) => ({
      ...prev,
      customFields: prev.customFields.filter((_, i) => i !== idx),
    }));
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? "Edit Software" : "Add Software"}
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        autoComplete="off"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-3xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D0D0F]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {isEdit ? `Edit Software — ${editingItem?.name}` : "Add Software Asset"}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Server credentials, DB passwords, API keys, Graph/SMTP secrets, GitHub tokens, and secret custom fields are AES-256-GCM encrypted.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Identity & Hosting */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Package className="h-4 w-4 text-indigo-500" />
              Software Identity &amp; Hosting
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <label className={labelCls}>Software Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Inventory Sync Engine"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Version</label>
                <input
                  type="text"
                  value={form.version}
                  onChange={(e) => setForm({ ...form, version: e.target.value })}
                  placeholder="2.4.1"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>Hosting Environment</label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-white/10 dark:bg-[#09090B]">
                  {(
                    [
                      { key: "live", label: "Live" },
                      { key: "company_server", label: "Company Server" },
                      { key: "localhost", label: "Localhost" },
                    ] as Array<{ key: SoftwareHosting; label: string }>
                  ).map((h) => (
                    <button
                      key={h.key}
                      type="button"
                      onClick={() => setForm({ ...form, hosting: h.key })}
                      className={cn(
                        "rounded-md py-1.5 text-[11px] font-medium transition",
                        form.hosting === h.key
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-white/12 dark:text-white"
                          : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400",
                      )}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Domain (Optional)</label>
                <input
                  type="text"
                  value={form.domain}
                  onChange={(e) => setForm({ ...form, domain: e.target.value })}
                  placeholder="https://sync.company.local"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className={labelCls}>Tech Stack (comma-separated)</label>
              <input
                type="text"
                value={form.techStack}
                onChange={(e) => setForm({ ...form, techStack: e.target.value })}
                placeholder="Node.js 22, FastAPI, PostgreSQL, Docker, PM2"
                className={inputCls}
              />
            </div>
          </section>

          {/* 2. Server Details */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Server className="h-4 w-4 text-indigo-500" />
                Server Details (IP, OS, Specs &amp; SSH)
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                <Lock className="h-3 w-3" /> Credentials Encrypted
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className={labelCls}>Server IP / Hostname</label>
                <input
                  type="text"
                  value={form.serverDetails.ip}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      serverDetails: { ...form.serverDetails, ip: e.target.value },
                    })
                  }
                  placeholder="192.168.10.45"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Operating System</label>
                <input
                  type="text"
                  value={form.serverDetails.os}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      serverDetails: { ...form.serverDetails, os: e.target.value },
                    })
                  }
                  placeholder="Ubuntu 24.04 LTS / Windows Server 2022"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Hardware Specs</label>
                <input
                  type="text"
                  value={form.serverDetails.specs}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      serverDetails: { ...form.serverDetails, specs: e.target.value },
                    })
                  }
                  placeholder="8 vCPU, 32GB RAM, 1TB NVMe"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className={labelCls}>SSH Username</label>
                <input
                  type="text"
                  value={form.serverDetails.sshUser}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      serverDetails: {
                        ...form.serverDetails,
                        sshUser: e.target.value,
                      },
                    })
                  }
                  placeholder="deploy"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>SSH Port</label>
                <input
                  type="text"
                  value={form.serverDetails.sshPort}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      serverDetails: {
                        ...form.serverDetails,
                        sshPort: e.target.value,
                      },
                    })
                  }
                  placeholder="22"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>SSH Password / Key Passphrase</label>
                <SecretInput
                  value={form.serverDetails.sshPasswordOrKey}
                  onChange={(val) =>
                    setForm({
                      ...form,
                      serverDetails: {
                        ...form.serverDetails,
                        sshPasswordOrKey: val,
                      },
                    })
                  }
                  placeholder="Encrypted SSH secret"
                />
              </div>
            </div>
          </section>

          {/* 3. Build Command for Company Server & Server Health / Storage */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Terminal className="h-4 w-4 text-emerald-500" />
              Build Command &amp; Server Health / Storage
            </div>

            <div className="space-y-1">
              <label className={labelCls}>
                Build Command for Company Server (one-click copy enabled)
              </label>
              <textarea
                rows={3}
                value={form.buildCommand}
                onChange={(e) =>
                  setForm({ ...form, buildCommand: e.target.value })
                }
                placeholder={"git pull origin main && npm ci && npm run build && pm2 restart inventory-sync"}
                className={cn(inputCls, "font-mono")}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className={labelCls}>Server Health Status</label>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-white/10 dark:bg-[#09090B]">
                  {(
                    ["healthy", "warning", "critical", "offline"] as ServerHealthStatus[]
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        setForm({ ...form, serverHealthStatus: st })
                      }
                      className={cn(
                        "rounded-md py-1 text-[11px] font-medium capitalize transition",
                        form.serverHealthStatus === st
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-white/12 dark:text-white"
                          : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400",
                      )}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className={labelCls}>
                  CPU / RAM / Storage Health Notes
                </label>
                <textarea
                  rows={2}
                  value={form.serverHealthNotes}
                  onChange={(e) =>
                    setForm({ ...form, serverHealthNotes: e.target.value })
                  }
                  placeholder="CPU ~22%, RAM 14/32 GB, NVMe 410/1000 GB free; nightly backups OK"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 4. Database & APIs */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Database className="h-4 w-4 text-emerald-500" />
              Database Configuration (AES-256 Encrypted)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={form.dbConfig.engine}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dbConfig: { ...form.dbConfig, engine: e.target.value },
                  })
                }
                placeholder="Engine (PostgreSQL / SQLite)"
                className={inputCls}
              />
              <input
                type="text"
                value={form.dbConfig.host}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dbConfig: { ...form.dbConfig, host: e.target.value },
                  })
                }
                placeholder="DB Host"
                className={cn(inputCls, "font-mono")}
              />
              <input
                type="text"
                value={form.dbConfig.port}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dbConfig: { ...form.dbConfig, port: e.target.value },
                  })
                }
                placeholder="Port (5432)"
                className={cn(inputCls, "font-mono")}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={form.dbConfig.databaseName}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dbConfig: { ...form.dbConfig, databaseName: e.target.value },
                  })
                }
                placeholder="Database Name"
                className={cn(inputCls, "font-mono")}
              />
              <input
                type="text"
                value={form.dbConfig.username}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dbConfig: { ...form.dbConfig, username: e.target.value },
                  })
                }
                placeholder="DB Username"
                className={cn(inputCls, "font-mono")}
              />
              <SecretInput
                value={form.dbConfig.password}
                onChange={(val) =>
                  setForm({
                    ...form,
                    dbConfig: { ...form.dbConfig, password: val },
                  })
                }
                placeholder="DB Password"
              />
            </div>

            <div className="mt-4 flex items-center gap-2 border-t border-zinc-200 pt-3 text-xs font-semibold text-zinc-900 dark:border-white/[0.08] dark:text-zinc-100">
              <Webhook className="h-4 w-4 text-indigo-500" />
              APIs &amp; Tokens (AES-256 Encrypted)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={form.apisConfig.baseUrl}
                onChange={(e) =>
                  setForm({
                    ...form,
                    apisConfig: { ...form.apisConfig, baseUrl: e.target.value },
                  })
                }
                placeholder="API Base URL (https://api.internal/v1)"
                className={cn(inputCls, "font-mono")}
              />
              <input
                type="text"
                value={form.apisConfig.authNotes}
                onChange={(e) =>
                  setForm({
                    ...form,
                    apisConfig: { ...form.apisConfig, authNotes: e.target.value },
                  })
                }
                placeholder="Auth method / rate limits"
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <textarea
                rows={2}
                value={form.apisConfig.endpoints}
                onChange={(e) =>
                  setForm({
                    ...form,
                    apisConfig: { ...form.apisConfig, endpoints: e.target.value },
                  })
                }
                placeholder="Key endpoints (/health, /sync, /webhooks)"
                className={cn(inputCls, "font-mono")}
              />
              <textarea
                rows={2}
                value={form.apisConfig.apiKeys}
                onChange={(e) =>
                  setForm({
                    ...form,
                    apisConfig: { ...form.apisConfig, apiKeys: e.target.value },
                  })
                }
                placeholder="API keys / secrets (encrypted at rest)"
                className={cn(inputCls, "font-mono")}
              />
            </div>
          </section>

          {/* 5. Graph API / SMTP & GitHub */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Mail className="h-4 w-4 text-amber-500" />
                Graph API / SMTP Config
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-white/10 dark:bg-[#09090B]">
                {(["none", "smtp", "graph_api", "both"] as MailMode[]).map(
                  (mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          mailConfig: { ...form.mailConfig, mode },
                        })
                      }
                      className={cn(
                        "rounded-md px-2 py-1 text-[10px] font-medium uppercase",
                        form.mailConfig.mode === mode
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-white/12 dark:text-white"
                          : "text-zinc-500 dark:text-zinc-400",
                      )}
                    >
                      {mode.replace("_", " ")}
                    </button>
                  ),
                )}
              </div>
            </div>

            {form.mailConfig.mode !== "none" && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    type="text"
                    value={form.mailConfig.senderEmail}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        mailConfig: {
                          ...form.mailConfig,
                          senderEmail: e.target.value,
                        },
                      })
                    }
                    placeholder="Sender Email"
                    className={cn(inputCls, "font-mono")}
                  />
                  <input
                    type="text"
                    value={form.mailConfig.smtpHost}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        mailConfig: {
                          ...form.mailConfig,
                          smtpHost: e.target.value,
                        },
                      })
                    }
                    placeholder="SMTP Host"
                    className={cn(inputCls, "font-mono")}
                  />
                  <input
                    type="text"
                    value={form.mailConfig.smtpPort}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        mailConfig: {
                          ...form.mailConfig,
                          smtpPort: e.target.value,
                        },
                      })
                    }
                    placeholder="SMTP Port (587)"
                    className={cn(inputCls, "font-mono")}
                  />
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={form.mailConfig.smtpUser}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        mailConfig: {
                          ...form.mailConfig,
                          smtpUser: e.target.value,
                        },
                      })
                    }
                    placeholder="SMTP Username"
                    className={cn(inputCls, "font-mono")}
                  />
                  <SecretInput
                    value={form.mailConfig.smtpPassword}
                    onChange={(val) =>
                      setForm({
                        ...form,
                        mailConfig: { ...form.mailConfig, smtpPassword: val },
                      })
                    }
                    placeholder="SMTP Password"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    type="text"
                    value={form.mailConfig.graphTenantId}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        mailConfig: {
                          ...form.mailConfig,
                          graphTenantId: e.target.value,
                        },
                      })
                    }
                    placeholder="Graph Tenant ID"
                    className={cn(inputCls, "font-mono")}
                  />
                  <input
                    type="text"
                    value={form.mailConfig.graphClientId}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        mailConfig: {
                          ...form.mailConfig,
                          graphClientId: e.target.value,
                        },
                      })
                    }
                    placeholder="Graph Client ID"
                    className={cn(inputCls, "font-mono")}
                  />
                  <SecretInput
                    value={form.mailConfig.graphClientSecret}
                    onChange={(val) =>
                      setForm({
                        ...form,
                        mailConfig: {
                          ...form.mailConfig,
                          graphClientSecret: val,
                        },
                      })
                    }
                    placeholder="Graph Client Secret"
                  />
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-white/[0.08]">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <GitBranch className="h-4 w-4 text-emerald-500" />
                GitHub Connection
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-white/10 dark:bg-[#09090B]">
                {(["none", "public", "private"] as GithubVisibility[]).map(
                  (vis) => (
                    <button
                      key={vis}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          githubConfig: { ...form.githubConfig, visibility: vis },
                        })
                      }
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[10px] font-medium uppercase",
                        form.githubConfig.visibility === vis
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-white/12 dark:text-white"
                          : "text-zinc-500 dark:text-zinc-400",
                      )}
                    >
                      {vis}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={form.githubConfig.repo}
                onChange={(e) =>
                  setForm({
                    ...form,
                    githubConfig: { ...form.githubConfig, repo: e.target.value },
                  })
                }
                placeholder="https://github.com/org/software-repo"
                className={cn(inputCls, "font-mono")}
              />
              <input
                type="text"
                value={form.githubConfig.branch}
                onChange={(e) =>
                  setForm({
                    ...form,
                    githubConfig: {
                      ...form.githubConfig,
                      branch: e.target.value,
                    },
                  })
                }
                placeholder="main"
                className={cn(inputCls, "font-mono")}
              />
            </div>
            <textarea
              rows={2}
              value={form.githubConfig.tokenOrSshNotes}
              onChange={(e) =>
                setForm({
                  ...form,
                  githubConfig: {
                    ...form.githubConfig,
                    tokenOrSshNotes: e.target.value,
                  },
                })
              }
              placeholder="GitHub PAT / SSH deploy key notes (AES-256 Encrypted)"
              className={cn(inputCls, "font-mono")}
            />
          </section>

          {/* 6. Dynamic Custom Fields */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Layers className="h-4 w-4 text-indigo-500" />
                Dynamic Custom Fields ({form.customFields.length})
              </div>
              <button
                type="button"
                onClick={addCustomFieldRow}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Custom Field
              </button>
            </div>

            {form.customFields.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 py-5 text-center text-xs text-zinc-400 dark:border-white/10">
                No custom fields yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {form.customFields.map((cf, idx) => (
                  <div
                    key={cf.id ?? `new-${idx}`}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:grid-cols-12 dark:border-white/[0.07] dark:bg-[#09090B]"
                  >
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        required
                        value={cf.fieldName}
                        onChange={(e) =>
                          updateCustomFieldRow(idx, { fieldName: e.target.value })
                        }
                        placeholder="Field Key"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type={cf.isEncrypted ? "password" : "text"}
                        value={cf.value}
                        onChange={(e) =>
                          updateCustomFieldRow(idx, { value: e.target.value })
                        }
                        placeholder="Field Value"
                        className={cn(inputCls, "font-mono")}
                      />
                    </div>
                    <div className="flex items-center gap-1.5 sm:col-span-4">
                      <select
                        value={cf.isEncrypted ? "secret" : cf.fieldType}
                        onChange={(e) => {
                          const v = e.target.value as WebsiteCustomFieldType;
                          updateCustomFieldRow(idx, {
                            fieldType: v,
                            isEncrypted: v === "secret",
                          });
                        }}
                        className={cn(inputCls, "flex-1")}
                      >
                        <option value="text">Plain Text</option>
                        <option value="secret">Secret (AES-256)</option>
                        <option value="url">URL</option>
                        <option value="number">Number</option>
                        <option value="date">Date</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => removeCustomFieldRow(idx)}
                        aria-label="Remove custom field"
                        className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-400 hover:border-red-500/40 hover:text-red-500 dark:border-white/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 7. General Notes */}
          <section className="space-y-2 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <label className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              General Operational Notes (AES-256 Encrypted)
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Release schedule, backup targets, maintenance contacts..."
              className={inputCls}
            />
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-6 py-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
            <Activity className="h-3 w-3 text-emerald-500" />
            AES-256-GCM vault protection active
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-transparent dark:text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? "Encrypting & Saving..."
                : isEdit
                  ? "Save Changes"
                  : "Create Software"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
