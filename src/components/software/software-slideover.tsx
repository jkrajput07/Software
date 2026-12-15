"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  Check,
  Code2,
  Copy,
  Database,
  Edit3,
  ExternalLink,
  FileCode2,
  GitBranch,
  HardDrive,
  Layers,
  Lock,
  Mail,
  Plus,
  Server,
  Terminal,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import { EntityEnvVaultPanel } from "@/components/env-vault/entity-env-vault-panel";
import { EntityIncidentTimeline } from "@/components/incidents/entity-incident-timeline";
import type { SoftwareDetailDTO } from "@/lib/software-types";
import type { WebsiteCustomFieldType } from "@/lib/website-types";
import { cn, formatRelativeTime } from "@/lib/utils";
import { GithubVisibilityBadge } from "@/components/websites/badges";
import { SecretFieldRow } from "@/components/websites/secret-field-row";
import { HostingBadge, ServerHealthBadge } from "./software-badges";

interface SoftwareSlideoverProps {
  item: SoftwareDetailDTO | null;
  loading: boolean;
  open: boolean;
  onClose: () => void;
  onEdit: (item: SoftwareDetailDTO) => void;
  onDelete: (id: string) => Promise<void>;
  onRefresh: (id: string) => Promise<void>;
}

type TabKey = "overview" | "build" | "connections" | "env" | "incidents" | "custom";

export function SoftwareSlideover({
  item,
  loading,
  open,
  onClose,
  onEdit,
  onDelete,
  onRefresh,
}: SoftwareSlideoverProps) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Inline custom field state
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [newType, setNewType] = useState<WebsiteCustomFieldType>("text");
  const [newSecret, setNewSecret] = useState(false);
  const [addingField, setAddingField] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [deletingFieldId, setDeletingFieldId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab("overview");
    setConfirmDelete(false);
    setFieldError(null);
  }, [open, item?.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleCopyBuildCmd() {
    if (!item?.buildCommand) return;
    await navigator.clipboard.writeText(item.buildCommand);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  }

  async function handleConfirmDelete() {
    if (!item) return;
    setDeleting(true);
    try {
      await onDelete(item.id);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  async function handleAddCustomField(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    setFieldError(null);
    if (!newKey.trim()) {
      setFieldError("Field key is required.");
      return;
    }

    setAddingField(true);
    try {
      const res = await fetch(`/api/software/${item.id}/custom-fields`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fieldName: newKey.trim(),
          fieldType: newSecret ? "secret" : newType,
          isEncrypted: newSecret || newType === "secret",
          value: newValue,
          sortOrder: item.customFields.length,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFieldError(data.error || "Failed to add field.");
        return;
      }
      setNewKey("");
      setNewValue("");
      setNewType("text");
      setNewSecret(false);
      await onRefresh(item.id);
    } finally {
      setAddingField(false);
    }
  }

  async function handleDeleteCustomField(fieldId: string) {
    if (!item) return;
    setDeletingFieldId(fieldId);
    try {
      const res = await fetch(
        `/api/software/${item.id}/custom-fields?fieldId=${encodeURIComponent(fieldId)}`,
        { method: "DELETE" },
      );
      if (res.ok) await onRefresh(item.id);
    } finally {
      setDeletingFieldId(null);
    }
  }

  const stackTags = item?.techStack
    ? item.techStack
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const tabs: Array<{
    id: TabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "overview", label: "Server & Stack", icon: Server },
    { id: "build", label: "Build & Health", icon: Terminal },
    { id: "connections", label: "DB, APIs, Mail & Git", icon: Database },
    { id: "env", label: ".env Vault", icon: FileCode2 },
    { id: "incidents", label: "Incidents", icon: Activity },
    {
      id: "custom",
      label: "Custom Fields",
      icon: Layers,
      badge: item?.customFields.length,
    },
  ];

  const domainHref =
    item?.domain && /^https?:\/\//i.test(item.domain)
      ? item.domain
      : item?.domain
        ? `https://${item.domain}`
        : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Software Details"
      className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D0D0F]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-6 py-4 dark:border-white/[0.08]">
          {loading || !item ? (
            <div className="space-y-2 py-1">
              <div className="h-5 w-44 animate-pulse rounded bg-zinc-200 dark:bg-white/10" />
              <div className="h-3.5 w-56 animate-pulse rounded bg-zinc-100 dark:bg-white/5" />
            </div>
          ) : (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {item.name}
                </h2>
                {item.version && (
                  <span className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200">
                    v{item.version.replace(/^v/i, "")}
                  </span>
                )}
                <HostingBadge hosting={item.hosting} />
                <ServerHealthBadge health={item.serverHealthStatus} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                {domainHref && (
                  <>
                    <a
                      href={domainHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {item.domain}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <span>•</span>
                  </>
                )}
                {item.serverIp && (
                  <>
                    <span className="font-mono">{item.serverIp}</span>
                    <span>•</span>
                  </>
                )}
                <span>Updated {formatRelativeTime(item.updatedAt)}</span>
              </div>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            {item && !loading && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-100 dark:hover:bg-white/[0.1]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
                {confirmDelete ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleConfirmDelete()}
                      className="inline-flex h-8 items-center rounded-lg bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {deleting ? "..." : "Confirm"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="inline-flex h-8 items-center rounded-lg border border-zinc-200 px-2 text-xs text-zinc-600 dark:border-white/10 dark:text-zinc-300"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Delete software"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 dark:border-white/10 dark:text-zinc-400 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close slide-over"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        {item && !loading && (
          <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200 px-6 pt-2 dark:border-white/[0.08]">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium transition",
                    active
                      ? "text-zinc-950 dark:text-white"
                      : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                  {t.badge !== undefined && t.badge > 0 && (
                    <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-white/10 dark:text-zinc-300">
                      {t.badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-t-full bg-indigo-500" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading || !item ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-16 animate-pulse rounded-xl bg-zinc-100 dark:bg-white/[0.04]"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {/* TAB 1: OVERVIEW & SERVER DETAILS */}
              {tab === "overview" && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      Tech Stack
                    </p>
                    {stackTags.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {stackTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs text-zinc-800 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-200"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400">Not specified</p>
                    )}
                  </div>

                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Server className="h-4 w-4 text-indigo-500" />
                      Server Details (IP, OS, Specs &amp; SSH Access)
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Server IP / Host"
                        value={item.serverDetails.ip}
                      />
                      <SecretFieldRow
                        label="Operating System"
                        value={item.serverDetails.os}
                        mono={false}
                      />
                    </div>
                    <SecretFieldRow
                      label="Hardware Specs (CPU / RAM / Storage)"
                      value={item.serverDetails.specs}
                      mono={false}
                    />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <SecretFieldRow
                        label="SSH Username"
                        value={item.serverDetails.sshUser}
                      />
                      <SecretFieldRow
                        label="SSH Port"
                        value={item.serverDetails.sshPort}
                      />
                      <SecretFieldRow
                        label="Optional Domain"
                        value={item.domain}
                      />
                    </div>
                    <SecretFieldRow
                      label="SSH Password / Key Notes"
                      value={item.serverDetails.sshPasswordOrKey}
                      secret
                      multiline
                    />
                    {item.serverDetails.accessNotes && (
                      <SecretFieldRow
                        label="Server Access Notes"
                        value={item.serverDetails.accessNotes}
                        multiline
                        mono={false}
                      />
                    )}
                  </section>

                  <SecretFieldRow
                    label="Operational Notes"
                    value={item.notes}
                    multiline
                    mono={false}
                    emptyPlaceholder="No operational notes recorded."
                  />
                </div>
              )}

              {/* TAB 2: BUILD COMMAND & SERVER HEALTH / STORAGE */}
              {tab === "build" && (
                <div className="space-y-5">
                  <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        <Terminal className="h-4 w-4 text-indigo-500" />
                        Build Command for Company Server
                      </div>
                      {item.buildCommand && (
                        <button
                          type="button"
                          onClick={() => void handleCopyBuildCmd()}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                            copiedCmd
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-200 dark:hover:bg-white/10",
                          )}
                        >
                          {copiedCmd ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Copied Command
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              One-Click Copy
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {item.buildCommand ? (
                      <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-zinc-800 bg-[#09090B] p-3.5 font-mono text-xs leading-relaxed text-emerald-300">
                        {item.buildCommand}
                      </pre>
                    ) : (
                      <p className="rounded-xl border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-400 dark:border-white/10">
                        No company server build command configured yet. Click Edit to add one.
                      </p>
                    )}
                  </section>

                  <section className="space-y-3 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        <Activity className="h-4 w-4 text-emerald-500" />
                        Server Health &amp; Storage Telemetry
                      </div>
                      <ServerHealthBadge health={item.serverHealthStatus} />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Host IP"
                        value={item.serverDetails.ip || item.serverIp}
                      />
                      <SecretFieldRow
                        label="Specs"
                        value={item.serverDetails.specs || item.serverSpecs}
                        mono={false}
                      />
                    </div>

                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/[0.07] dark:bg-[#09090B]">
                      <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        <HardDrive className="h-3.5 w-3.5" />
                        CPU / RAM / Storage Health Notes
                      </div>
                      <p className="whitespace-pre-wrap text-xs text-zinc-800 dark:text-zinc-200">
                        {item.serverHealthNotes || "No health or storage notes logged."}
                      </p>
                    </div>
                  </section>
                </div>
              )}

              {/* TAB 3: DATABASE, APIS, GRAPH/SMTP, GITHUB */}
              {tab === "connections" && (
                <div className="space-y-5">
                  {/* Database */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Database className="h-4 w-4 text-emerald-500" />
                      Database Configuration
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <SecretFieldRow label="Engine" value={item.dbConfig.engine} />
                      <SecretFieldRow label="Host" value={item.dbConfig.host} />
                      <SecretFieldRow label="Port" value={item.dbConfig.port} />
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Database Name"
                        value={item.dbConfig.databaseName}
                      />
                      <SecretFieldRow
                        label="Username"
                        value={item.dbConfig.username}
                      />
                    </div>
                    <SecretFieldRow
                      label="DB Password"
                      value={item.dbConfig.password}
                      secret
                    />
                    {item.dbConfig.notes && (
                      <SecretFieldRow
                        label="Database Notes"
                        value={item.dbConfig.notes}
                        multiline
                        mono={false}
                      />
                    )}
                  </section>

                  {/* APIs */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Webhook className="h-4 w-4 text-indigo-500" />
                      APIs &amp; Integrations
                    </div>
                    <SecretFieldRow
                      label="API Base URL"
                      value={item.apisConfig.baseUrl}
                    />
                    <SecretFieldRow
                      label="Endpoints / Routes"
                      value={item.apisConfig.endpoints}
                      multiline
                    />
                    <SecretFieldRow
                      label="API Keys / Bearer Tokens"
                      value={item.apisConfig.apiKeys}
                      secret
                      multiline
                    />
                    {item.apisConfig.authNotes && (
                      <SecretFieldRow
                        label="API Auth Notes"
                        value={item.apisConfig.authNotes}
                        multiline
                        mono={false}
                      />
                    )}
                  </section>

                  {/* Graph API / SMTP */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        <Mail className="h-4 w-4 text-amber-500" />
                        Graph API / SMTP Config
                      </div>
                      <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[10px] uppercase text-zinc-600 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-300">
                        Mode: {item.mailConfig.mode.replace("_", " ")}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <SecretFieldRow
                        label="SMTP Host"
                        value={item.mailConfig.smtpHost}
                      />
                      <SecretFieldRow
                        label="SMTP Port"
                        value={item.mailConfig.smtpPort}
                      />
                      <SecretFieldRow
                        label="Sender Email"
                        value={item.mailConfig.senderEmail}
                      />
                    </div>
                    <SecretFieldRow
                      label="SMTP Username"
                      value={item.mailConfig.smtpUser}
                    />
                    <SecretFieldRow
                      label="SMTP Password"
                      value={item.mailConfig.smtpPassword}
                      secret
                    />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Graph Tenant ID"
                        value={item.mailConfig.graphTenantId}
                      />
                      <SecretFieldRow
                        label="Graph Client ID"
                        value={item.mailConfig.graphClientId}
                      />
                    </div>
                    <SecretFieldRow
                      label="Graph Client Secret"
                      value={item.mailConfig.graphClientSecret}
                      secret
                    />
                  </section>

                  {/* GitHub */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        <GitBranch className="h-4 w-4 text-emerald-500" />
                        GitHub Repository
                      </div>
                      <GithubVisibilityBadge
                        visibility={item.githubConfig.visibility}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Repository"
                        value={item.githubConfig.repo}
                      />
                      <SecretFieldRow
                        label="Branch"
                        value={item.githubConfig.branch}
                      />
                    </div>
                    <SecretFieldRow
                      label="Token / SSH Deploy Notes"
                      value={item.githubConfig.tokenOrSshNotes}
                      secret
                      multiline
                    />
                  </section>
                </div>
              )}

              {/* TAB 4: DYNAMIC CUSTOM FIELDS */}
              {tab === "custom" && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Dynamic Custom Fields ({item.customFields.length})
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Attach unlimited Key : Value or AES-256 encrypted Secret fields to this software asset.
                    </p>
                  </div>

                  {item.customFields.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-300 py-8 text-center text-xs text-zinc-500 dark:border-white/15 dark:text-zinc-400">
                      No custom fields attached yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {item.customFields.map((cf) => (
                        <div key={cf.id} className="group relative">
                          <SecretFieldRow
                            label={cf.fieldName}
                            value={cf.value}
                            secret={cf.isEncrypted || cf.fieldType === "secret"}
                            multiline={cf.value.includes("\n")}
                          />
                          <button
                            type="button"
                            disabled={deletingFieldId === cf.id}
                            onClick={() => void handleDeleteCustomField(cf.id)}
                            aria-label={`Delete ${cf.fieldName}`}
                            className="absolute -right-2 -top-2 hidden h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-400 shadow-xs transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 group-hover:inline-flex dark:border-white/15 dark:bg-[#141417]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={handleAddCustomField}
                    autoComplete="off"
                    className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-white/[0.08] dark:bg-[#111113]"
                  >
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Quick Add Custom Field
                    </p>
                    {fieldError && (
                      <p className="text-xs text-red-600 dark:text-red-400">
                        {fieldError}
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={newKey}
                        onChange={(e) => setNewKey(e.target.value)}
                        placeholder="Field Key (e.g. Docker Registry PAT)"
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                      <input
                        type={newSecret ? "password" : "text"}
                        value={newValue}
                        onChange={(e) => setNewValue(e.target.value)}
                        placeholder="Field Value"
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                          <input
                            type="checkbox"
                            checked={newSecret}
                            onChange={(e) => {
                              setNewSecret(e.target.checked);
                              if (e.target.checked) setNewType("secret");
                              else if (newType === "secret") setNewType("text");
                            }}
                            className="h-3.5 w-3.5 accent-indigo-600"
                          />
                          <Lock className="h-3 w-3 text-indigo-500" />
                          Encrypt as Secret (AES-256)
                        </label>
                        {!newSecret && (
                          <select
                            value={newType}
                            onChange={(e) =>
                              setNewType(e.target.value as WebsiteCustomFieldType)
                            }
                            className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] text-zinc-700 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-300"
                          >
                            <option value="text">Text</option>
                            <option value="url">URL</option>
                            <option value="number">Number</option>
                            <option value="date">Date</option>
                          </select>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={addingField || !newKey.trim()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {addingField ? "Saving..." : "Add Field"}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {tab === "env" && (
                <EntityEnvVaultPanel
                  entityType="software"
                  entityId={item.id}
                  entityName={item.name}
                />
              )}

              {tab === "incidents" && (
                <EntityIncidentTimeline
                  entityType="software"
                  entityId={item.id}
                  entityName={item.name}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
