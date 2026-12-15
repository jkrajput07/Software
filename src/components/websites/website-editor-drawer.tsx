"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Cloud,
  Database,
  Eye,
  EyeOff,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Server,
  Trash2,
  X,
} from "lucide-react";
import { formatIsoDateInput } from "@/lib/expiry";
import {
  emptyWebsiteForm,
  type MailMode,
  type WebsiteCustomFieldType,
  type WebsiteDetailDTO,
  type WebsiteMutationInput,
  type WebsiteStatus,
  type GithubVisibility,
} from "@/lib/website-types";
import { cn } from "@/lib/utils";

interface WebsiteEditorDrawerProps {
  open: boolean;
  editingWebsite: WebsiteDetailDTO | null;
  onClose: () => void;
  onSaved: (saved: WebsiteDetailDTO, isEdit: boolean) => void;
}

function generateStrongPassword(length = 20): string {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function detailToFormInput(w: WebsiteDetailDTO): WebsiteMutationInput {
  return {
    name: w.name,
    url: w.url,
    status: w.status,
    techStack: w.techStack,
    primaryEmail: w.primaryEmail,
    hostingProvider: w.hostingProvider,
    registrar: w.registrar,
    domainExpiresAt: formatIsoDateInput(w.domainExpiresAt),
    sslExpiresAt: formatIsoDateInput(w.sslExpiresAt),
    adminCreds: { ...w.adminCreds },
    dbConfig: { ...w.dbConfig },
    cpanelConfig: { ...w.cpanelConfig },
    mailConfig: { ...w.mailConfig },
    cloudflareConfig: { ...w.cloudflareConfig },
    githubConfig: { ...w.githubConfig },
    notes: w.notes,
    customFields: w.customFields.map((cf, idx) => ({
      id: cf.id,
      fieldName: cf.fieldName,
      fieldType: cf.fieldType,
      isEncrypted: cf.isEncrypted,
      value: cf.value,
      sortOrder: idx,
    })),
  };
}

const inputCls =
  "w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100";

const labelCls = "block text-[11px] font-medium text-zinc-600 dark:text-zinc-400";

function PasswordInput({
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
          onChange(generateStrongPassword(20));
          setShow(true);
        }}
        title="Generate 20-char random password"
        className="inline-flex h-[34px] shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white px-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
      >
        <RefreshCw className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function WebsiteEditorDrawer({
  open,
  editingWebsite,
  onClose,
  onSaved,
}: WebsiteEditorDrawerProps) {
  const isEdit = Boolean(editingWebsite);
  const [form, setForm] = useState<WebsiteMutationInput>(emptyWebsiteForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(editingWebsite ? detailToFormInput(editingWebsite) : emptyWebsiteForm());
  }, [open, editingWebsite]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.name.trim() || !form.url.trim()) {
      setError("Website Name and Domain URL are required.");
      return;
    }

    const cleanedCustomFields = form.customFields
      .filter((f) => f.fieldName.trim().length > 0)
      .map((f, idx) => ({ ...f, sortOrder: idx }));

    setSaving(true);
    try {
      const endpoint = editingWebsite
        ? `/api/websites/${editingWebsite.id}`
        : "/api/websites";
      const method = editingWebsite ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          customFields: cleanedCustomFields,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save website.");
        return;
      }

      onSaved(data.website, isEdit);
    } catch {
      setError("Network error while saving website.");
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
    patch: Partial<WebsiteMutationInput["customFields"][number]>,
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
      aria-label={isEdit ? "Edit Website" : "Add Website"}
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        autoComplete="off"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-3xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D0D0F]"
      >
        {/* Sticky Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {isEdit ? `Edit Website — ${editingWebsite?.name}` : "Add New Website"}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              All passwords, tokens, SMTP/Graph credentials, and secret custom fields are encrypted at rest with AES-256-GCM.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Form Sections */}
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

          {/* 1. Core Identity, Status & Expiry */}
          <section className="space-y-4 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Globe className="h-4 w-4 text-indigo-500" />
              Website Identity, Status & Expiries
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>Website Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Corporate ERP Portal"
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label className={labelCls}>Domain URL *</label>
                <input
                  type="text"
                  required
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  placeholder="https://erp.company.com"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className={labelCls}>Deployment Status</label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-white/10 dark:bg-[#09090B]">
                  {(["live", "staging", "localhost"] as WebsiteStatus[]).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setForm({ ...form, status: st })}
                        className={cn(
                          "rounded-md py-1.5 text-[11px] font-medium capitalize transition",
                          form.status === st
                            ? "bg-white text-zinc-950 shadow-xs dark:bg-white/12 dark:text-white"
                            : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200",
                        )}
                      >
                        {st}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className={labelCls}>Domain Expiry</label>
                <input
                  type="date"
                  value={form.domainExpiresAt ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, domainExpiresAt: e.target.value })
                  }
                  className={cn(inputCls, "font-mono")}
                />
              </div>

              <div className="space-y-1">
                <label className={labelCls}>API / SSL Expiry</label>
                <input
                  type="date"
                  value={form.sslExpiresAt ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, sslExpiresAt: e.target.value })
                  }
                  className={cn(inputCls, "font-mono")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>
                  Tech Stack (comma-separated)
                </label>
                <input
                  type="text"
                  value={form.techStack}
                  onChange={(e) =>
                    setForm({ ...form, techStack: e.target.value })
                  }
                  placeholder="Next.js, PostgreSQL, Nginx, Docker"
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label className={labelCls}>Primary Email Used</label>
                <input
                  type="email"
                  value={form.primaryEmail}
                  onChange={(e) =>
                    setForm({ ...form, primaryEmail: e.target.value })
                  }
                  placeholder="ops-admin@company.com"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>Hosting Provider</label>
                <input
                  type="text"
                  value={form.hostingProvider}
                  onChange={(e) =>
                    setForm({ ...form, hostingProvider: e.target.value })
                  }
                  placeholder="Hetzner / AWS / On-Prem / cPanel Shared"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Domain Registrar</label>
                <input
                  type="text"
                  value={form.registrar}
                  onChange={(e) =>
                    setForm({ ...form, registrar: e.target.value })
                  }
                  placeholder="Cloudflare / Namecheap / GoDaddy"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 2. Admin Panel Credentials */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <KeyRound className="h-4 w-4 text-indigo-500" />
                Admin Panel Credentials
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                <Lock className="h-3 w-3" /> AES-256 Encrypted
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className={labelCls}>Admin Panel URL</label>
                <input
                  type="text"
                  value={form.adminCreds.url}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      adminCreds: { ...form.adminCreds, url: e.target.value },
                    })
                  }
                  placeholder="https://erp.company.com/wp-admin"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Admin Username</label>
                <input
                  type="text"
                  value={form.adminCreds.username}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      adminCreds: {
                        ...form.adminCreds,
                        username: e.target.value,
                      },
                    })
                  }
                  placeholder="superadmin"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Admin Password</label>
                <PasswordInput
                  value={form.adminCreds.password}
                  onChange={(val) =>
                    setForm({
                      ...form,
                      adminCreds: { ...form.adminCreds, password: val },
                    })
                  }
                  placeholder="Admin password"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Admin Access Notes</label>
              <input
                type="text"
                value={form.adminCreds.notes}
                onChange={(e) =>
                  setForm({
                    ...form,
                    adminCreds: { ...form.adminCreds, notes: e.target.value },
                  })
                }
                placeholder="IP allowlist, SSO bypass URL, recovery PIN..."
                className={inputCls}
              />
            </div>
          </section>

          {/* 3. Database Details */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Database className="h-4 w-4 text-emerald-500" />
                Database Details & Password
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                <Lock className="h-3 w-3" /> AES-256 Encrypted
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className={labelCls}>DB Engine</label>
                <input
                  type="text"
                  value={form.dbConfig.engine}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      dbConfig: { ...form.dbConfig, engine: e.target.value },
                    })
                  }
                  placeholder="PostgreSQL 16 / MySQL 8 / SQLite"
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>DB Host</label>
                <input
                  type="text"
                  value={form.dbConfig.host}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      dbConfig: { ...form.dbConfig, host: e.target.value },
                    })
                  }
                  placeholder="127.0.0.1 or db.internal"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>DB Port</label>
                <input
                  type="text"
                  value={form.dbConfig.port}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      dbConfig: { ...form.dbConfig, port: e.target.value },
                    })
                  }
                  placeholder="5432 / 3306"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className={labelCls}>Database Name</label>
                <input
                  type="text"
                  value={form.dbConfig.databaseName}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      dbConfig: {
                        ...form.dbConfig,
                        databaseName: e.target.value,
                      },
                    })
                  }
                  placeholder="erp_prod"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>DB Username</label>
                <input
                  type="text"
                  value={form.dbConfig.username}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      dbConfig: { ...form.dbConfig, username: e.target.value },
                    })
                  }
                  placeholder="erp_app_user"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>DB Password</label>
                <PasswordInput
                  value={form.dbConfig.password}
                  onChange={(val) =>
                    setForm({
                      ...form,
                      dbConfig: { ...form.dbConfig, password: val },
                    })
                  }
                  placeholder="Database password"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className={labelCls}>Database Connection Notes</label>
              <input
                type="text"
                value={form.dbConfig.notes}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dbConfig: { ...form.dbConfig, notes: e.target.value },
                  })
                }
                placeholder="SSL mode, backup schedule, read-replica host..."
                className={inputCls}
              />
            </div>
          </section>

          {/* 4. cPanel Details */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Server className="h-4 w-4 text-amber-500" />
                cPanel Details & Password
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                <Lock className="h-3 w-3" /> AES-256 Encrypted
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className={labelCls}>cPanel URL</label>
                <input
                  type="text"
                  value={form.cpanelConfig.url}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cpanelConfig: {
                        ...form.cpanelConfig,
                        url: e.target.value,
                      },
                    })
                  }
                  placeholder="https://cpanel.company.com:2083"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Host / IP</label>
                <input
                  type="text"
                  value={form.cpanelConfig.host}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cpanelConfig: {
                        ...form.cpanelConfig,
                        host: e.target.value,
                      },
                    })
                  }
                  placeholder="203.0.113.10"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Port</label>
                <input
                  type="text"
                  value={form.cpanelConfig.port}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cpanelConfig: {
                        ...form.cpanelConfig,
                        port: e.target.value,
                      },
                    })
                  }
                  placeholder="2083 / 2087"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>cPanel Username</label>
                <input
                  type="text"
                  value={form.cpanelConfig.username}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cpanelConfig: {
                        ...form.cpanelConfig,
                        username: e.target.value,
                      },
                    })
                  }
                  placeholder="cpuser"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>cPanel Password</label>
                <PasswordInput
                  value={form.cpanelConfig.password}
                  onChange={(val) =>
                    setForm({
                      ...form,
                      cpanelConfig: { ...form.cpanelConfig, password: val },
                    })
                  }
                  placeholder="cPanel password"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className={labelCls}>cPanel Notes</label>
              <input
                type="text"
                value={form.cpanelConfig.notes}
                onChange={(e) =>
                  setForm({
                    ...form,
                    cpanelConfig: {
                      ...form.cpanelConfig,
                      notes: e.target.value,
                    },
                  })
                }
                placeholder="WHM root notes, FTP paths, cron jobs..."
                className={inputCls}
              />
            </div>
          </section>

          {/* 5. Graph API / SMTP Config */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Mail className="h-4 w-4 text-indigo-500" />
                Graph API / SMTP Configuration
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
                        "rounded-md px-2 py-1 text-[10px] font-medium uppercase transition",
                        form.mailConfig.mode === mode
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-white/12 dark:text-white"
                          : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400",
                      )}
                    >
                      {mode.replace("_", " ")}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className={labelCls}>Sender / Relay Email</label>
              <input
                type="email"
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
                placeholder="noreply@company.com"
                className={cn(inputCls, "font-mono")}
              />
            </div>

            {(form.mailConfig.mode === "smtp" ||
              form.mailConfig.mode === "both" ||
              form.mailConfig.smtpHost) && (
              <div className="space-y-3 rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3 dark:border-white/[0.06] dark:bg-[#09090B]">
                <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                  SMTP Relay Settings
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className={labelCls}>SMTP Host</label>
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
                      placeholder="smtp.office365.com"
                      className={cn(inputCls, "font-mono")}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>SMTP Port</label>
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
                      placeholder="587 / 465"
                      className={cn(inputCls, "font-mono")}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>Encryption</label>
                    <select
                      value={form.mailConfig.smtpEncryption}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          mailConfig: {
                            ...form.mailConfig,
                            smtpEncryption: e.target.value,
                          },
                        })
                      }
                      className={inputCls}
                    >
                      <option value="STARTTLS">STARTTLS</option>
                      <option value="SSL/TLS">SSL/TLS</option>
                      <option value="NONE">None</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className={labelCls}>SMTP Username</label>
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
                      placeholder="smtp-user@company.com"
                      className={cn(inputCls, "font-mono")}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>SMTP Password / App Key</label>
                    <PasswordInput
                      value={form.mailConfig.smtpPassword}
                      onChange={(val) =>
                        setForm({
                          ...form,
                          mailConfig: {
                            ...form.mailConfig,
                            smtpPassword: val,
                          },
                        })
                      }
                      placeholder="SMTP password"
                    />
                  </div>
                </div>
              </div>
            )}

            {(form.mailConfig.mode === "graph_api" ||
              form.mailConfig.mode === "both" ||
              form.mailConfig.graphClientId) && (
              <div className="space-y-3 rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3 dark:border-white/[0.06] dark:bg-[#09090B]">
                <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                  Microsoft Graph API Settings
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className={labelCls}>Tenant ID</label>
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
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      className={cn(inputCls, "font-mono")}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>Client (App) ID</label>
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
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      className={cn(inputCls, "font-mono")}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className={labelCls}>Graph Client Secret</label>
                  <PasswordInput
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
                    placeholder="Azure AD App Client Secret"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className={labelCls}>Mail / Graph API Notes</label>
              <input
                type="text"
                value={form.mailConfig.notes}
                onChange={(e) =>
                  setForm({
                    ...form,
                    mailConfig: { ...form.mailConfig, notes: e.target.value },
                  })
                }
                placeholder="DKIM/SPF notes, Mail.Send scope, secret rotation owner..."
                className={inputCls}
              />
            </div>
          </section>

          {/* 6. Cloudflare Tunnel Full Details */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Cloud className="h-4 w-4 text-amber-500" />
                Cloudflare Tunnel Full Details
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                <Lock className="h-3 w-3" /> AES-256 Encrypted
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>Tunnel ID</label>
                <input
                  type="text"
                  value={form.cloudflareConfig.tunnelId}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cloudflareConfig: {
                        ...form.cloudflareConfig,
                        tunnelId: e.target.value,
                      },
                    })
                  }
                  placeholder="cf-tunnel-uuid-here"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Tunnel Name</label>
                <input
                  type="text"
                  value={form.cloudflareConfig.tunnelName}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cloudflareConfig: {
                        ...form.cloudflareConfig,
                        tunnelName: e.target.value,
                      },
                    })
                  }
                  placeholder="prod-erp-edge-tunnel"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>Public Hostnames</label>
                <textarea
                  rows={2}
                  value={form.cloudflareConfig.hostnames}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cloudflareConfig: {
                        ...form.cloudflareConfig,
                        hostnames: e.target.value,
                      },
                    })
                  }
                  placeholder={"erp.company.com\napi.company.com"}
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Mapped Local Ports / Services</label>
                <textarea
                  rows={2}
                  value={form.cloudflareConfig.ports}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cloudflareConfig: {
                        ...form.cloudflareConfig,
                        ports: e.target.value,
                      },
                    })
                  }
                  placeholder={"http://localhost:3000\nhttp://localhost:8080"}
                  className={cn(inputCls, "font-mono")}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className={labelCls}>Tunnel Token (Encrypted)</label>
              <PasswordInput
                value={form.cloudflareConfig.tunnelToken}
                onChange={(val) =>
                  setForm({
                    ...form,
                    cloudflareConfig: {
                      ...form.cloudflareConfig,
                      tunnelToken: val,
                    },
                  })
                }
                placeholder="eyJhIjoi..."
              />
            </div>

            <div className="space-y-1">
              <label className={labelCls}>Cloudflare Tunnel Notes</label>
              <textarea
                rows={2}
                value={form.cloudflareConfig.notes}
                onChange={(e) =>
                  setForm({
                    ...form,
                    cloudflareConfig: {
                      ...form.cloudflareConfig,
                      notes: e.target.value,
                    },
                  })
                }
                placeholder="Zero Trust access policies, cloudflared host machine, systemd service name..."
                className={inputCls}
              />
            </div>
          </section>

          {/* 7. GitHub Connection */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex flex-wrap items-center justify-between gap-2">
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
                          githubConfig: {
                            ...form.githubConfig,
                            visibility: vis,
                          },
                        })
                      }
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[10px] font-medium uppercase transition",
                        form.githubConfig.visibility === vis
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-white/12 dark:text-white"
                          : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400",
                      )}
                    >
                      {vis}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className={labelCls}>Repository URL or org/repo</label>
                <input
                  type="text"
                  value={form.githubConfig.repo}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      githubConfig: {
                        ...form.githubConfig,
                        repo: e.target.value,
                      },
                    })
                  }
                  placeholder="https://github.com/org/erp-web"
                  className={cn(inputCls, "font-mono")}
                />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Deploy Branch</label>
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
            </div>

            <div className="space-y-1">
              <label className={labelCls}>
                Token / SSH Deploy Key Notes (AES-256 Encrypted)
              </label>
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
                placeholder="ghp_... or SSH deploy key alias / webhook secret"
                className={cn(inputCls, "font-mono")}
              />
            </div>
          </section>

          {/* 8. Dynamic Custom Fields */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  <Layers className="h-4 w-4 text-indigo-500" />
                  Dynamic Custom Fields ({form.customFields.length})
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  Add unlimited Key : Value or AES-256 encrypted Secret fields specific to this website.
                </p>
              </div>
              <button
                type="button"
                onClick={addCustomFieldRow}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Custom Field
              </button>
            </div>

            {form.customFields.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 py-5 text-center text-xs text-zinc-400 dark:border-white/10 dark:text-zinc-500">
                No custom fields yet. Click &ldquo;Add Custom Field&rdquo; to attach custom metadata or encrypted secrets.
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
                        className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500 dark:border-white/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 9. General Notes */}
          <section className="space-y-2 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
            <label className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              General Operational Notes (AES-256 Encrypted)
            </label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Deployment runbooks, escalation contacts, maintenance windows..."
              className={inputCls}
            />
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-6 py-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            <Lock className="h-3 w-3 text-emerald-500" />
            Encrypted with active vault DEK on save
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-white/10 dark:bg-transparent dark:text-zinc-300 dark:hover:bg-white/[0.05]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? "Encrypting & Saving..."
                : isEdit
                  ? "Save Changes"
                  : "Create Website"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
