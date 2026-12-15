"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Cloud,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Plus,
  Server,
  Shield,
  Trash2,
  X,
} from "lucide-react";
import { EntityEnvVaultPanel } from "@/components/env-vault/entity-env-vault-panel";
import { EntityIncidentTimeline } from "@/components/incidents/entity-incident-timeline";
import type {
  WebsiteCustomFieldType,
  WebsiteDetailDTO,
} from "@/lib/website-types";
import { cn, formatRelativeTime } from "@/lib/utils";
import {
  ExpiryBadge,
  GithubVisibilityBadge,
  WebsiteStatusBadge,
} from "./badges";
import { SecretFieldRow } from "./secret-field-row";

interface WebsiteSlideoverProps {
  website: WebsiteDetailDTO | null;
  loading: boolean;
  open: boolean;
  onClose: () => void;
  onEdit: (website: WebsiteDetailDTO) => void;
  onDelete: (websiteId: string) => Promise<void>;
  onRefreshWebsite: (websiteId: string) => Promise<void>;
}

type SlideoverTab = "overview" | "passwords" | "infra" | "env" | "incidents" | "custom";

export function WebsiteSlideover({
  website,
  loading,
  open,
  onClose,
  onEdit,
  onDelete,
  onRefreshWebsite,
}: WebsiteSlideoverProps) {
  const [tab, setTab] = useState<SlideoverTab>("overview");
  const [revealAllPasswords, setRevealAllPasswords] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Inline custom field form state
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
    setRevealAllPasswords(false);
    setConfirmDelete(false);
    setFieldError(null);
  }, [open, website?.id]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleConfirmDelete() {
    if (!website) return;
    setDeleting(true);
    try {
      await onDelete(website.id);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  async function handleAddCustomField(e: React.FormEvent) {
    e.preventDefault();
    if (!website) return;
    setFieldError(null);

    if (!newKey.trim()) {
      setFieldError("Field key is required.");
      return;
    }

    setAddingField(true);
    try {
      const res = await fetch(`/api/websites/${website.id}/custom-fields`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fieldName: newKey.trim(),
          fieldType: newSecret ? "secret" : newType,
          isEncrypted: newSecret || newType === "secret",
          value: newValue,
          sortOrder: website.customFields.length,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFieldError(data.error || "Failed to add field");
        return;
      }
      setNewKey("");
      setNewValue("");
      setNewType("text");
      setNewSecret(false);
      await onRefreshWebsite(website.id);
    } catch {
      setFieldError("Failed to save custom field.");
    } finally {
      setAddingField(false);
    }
  }

  async function handleDeleteCustomField(fieldId: string) {
    if (!website) return;
    setDeletingFieldId(fieldId);
    try {
      const res = await fetch(
        `/api/websites/${website.id}/custom-fields?fieldId=${encodeURIComponent(fieldId)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        await onRefreshWebsite(website.id);
      }
    } finally {
      setDeletingFieldId(null);
    }
  }

  const hasExpiryAlert =
    website &&
    (["expired", "critical", "warning"].includes(website.domainExpiry.severity) ||
      ["expired", "critical", "warning"].includes(website.sslExpiry.severity));

  const stackTags = website?.techStack
    ? website.techStack
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const tabs: Array<{
    id: SlideoverTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "overview", label: "Overview", icon: Globe },
    { id: "passwords", label: "Passwords", icon: KeyRound },
    { id: "infra", label: "Infra, Mail & Git", icon: Server },
    { id: "env", label: ".env Vault", icon: FileCode2 },
    { id: "incidents", label: "Incidents", icon: Activity },
    {
      id: "custom",
      label: "Custom Fields",
      icon: Layers,
      badge: website?.customFields.length,
    },
  ];

  const normalizedHref =
    website && /^https?:\/\//i.test(website.url)
      ? website.url
      : website
        ? `https://${website.url}`
        : "#";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Website Details"
      className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D0D0F]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-6 py-4 dark:border-white/[0.08]">
          {loading || !website ? (
            <div className="space-y-2 py-1">
              <div className="h-5 w-44 animate-pulse rounded bg-zinc-200 dark:bg-white/10" />
              <div className="h-3.5 w-60 animate-pulse rounded bg-zinc-100 dark:bg-white/5" />
            </div>
          ) : (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {website.name}
                </h2>
                <WebsiteStatusBadge status={website.status} />
                <GithubVisibilityBadge visibility={website.githubVisibility} />
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <a
                  href={normalizedHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 truncate font-mono text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {website.url}
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
                <span>•</span>
                <span>Updated {formatRelativeTime(website.updatedAt)}</span>
              </div>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            {website && !loading && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(website)}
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
                    aria-label="Delete website"
                    title="Delete website"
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

        {/* Tab Bar */}
        {website && !loading && (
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
          {loading || !website ? (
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
              {/* Expiry Alert Callout */}
              {hasExpiryAlert && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div className="space-y-1">
                    <p className="font-semibold">Expiry Attention Required</p>
                    <div className="flex flex-wrap gap-2">
                      <ExpiryBadge evaluation={website.domainExpiry} prefix="Domain" />
                      <ExpiryBadge evaluation={website.sslExpiry} prefix="API / SSL" />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 1: OVERVIEW */}
              {tab === "overview" && (
                <div className="space-y-5">
                  {/* Expiry Summary Grid */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
                      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Domain Expiry
                      </p>
                      <div className="mt-2">
                        <ExpiryBadge evaluation={website.domainExpiry} />
                      </div>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
                      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        API / SSL Expiry
                      </p>
                      <div className="mt-2">
                        <ExpiryBadge evaluation={website.sslExpiry} />
                      </div>
                    </div>
                  </div>

                  {/* Tech Stack */}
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
                      <p className="text-xs text-zinc-400 dark:text-zinc-500">
                        Not specified
                      </p>
                    )}
                  </div>

                  {/* Primary Metadata */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <SecretFieldRow
                      label="Primary Email Used"
                      value={website.primaryEmail}
                    />
                    <SecretFieldRow
                      label="Cloudflare Tunnel ID"
                      value={website.cloudflareConfig.tunnelId || website.cloudflareTunnelId}
                    />
                    <SecretFieldRow
                      label="Hosting Provider"
                      value={website.hostingProvider}
                      mono={false}
                    />
                    <SecretFieldRow
                      label="Domain Registrar"
                      value={website.registrar}
                      mono={false}
                    />
                  </div>

                  {/* Operational Notes */}
                  <SecretFieldRow
                    label="Operational Notes"
                    value={website.notes}
                    multiline
                    mono={false}
                    emptyPlaceholder="No operational notes recorded."
                  />
                </div>
              )}

              {/* TAB 2: PASSWORDS (ADMIN, DB, CPANEL) */}
              {tab === "passwords" && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-xs text-indigo-700 dark:text-indigo-300">
                      <Shield className="h-4 w-4 shrink-0" />
                      <span>
                        Decrypted on demand using your active session DEK. One-click copy works even while masked.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRevealAllPasswords((v) => !v)}
                      className="ml-3 inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-white px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 dark:bg-[#09090B] dark:text-indigo-300 dark:hover:bg-white/5"
                    >
                      {revealAllPasswords ? (
                        <>
                          <EyeOff className="h-3 w-3" /> Hide All
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3" /> Reveal All
                        </>
                      )}
                    </button>
                  </div>

                  {/* Admin Panel Credentials */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <KeyRound className="h-4 w-4 text-indigo-500" />
                      Admin Panel Credentials
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Admin Panel URL"
                        value={website.adminCreds.url}
                      />
                      <SecretFieldRow
                        label="Admin Username"
                        value={website.adminCreds.username}
                      />
                    </div>
                    <SecretFieldRow
                      label="Admin Password"
                      value={website.adminCreds.password}
                      secret
                      forceReveal={revealAllPasswords}
                    />
                    {website.adminCreds.notes && (
                      <SecretFieldRow
                        label="Admin Notes"
                        value={website.adminCreds.notes}
                        multiline
                        mono={false}
                      />
                    )}
                  </section>

                  {/* Database Credentials */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Database className="h-4 w-4 text-emerald-500" />
                      Database Connection & Password
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <SecretFieldRow
                        label="Engine"
                        value={website.dbConfig.engine}
                      />
                      <SecretFieldRow label="Host" value={website.dbConfig.host} />
                      <SecretFieldRow label="Port" value={website.dbConfig.port} />
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Database Name"
                        value={website.dbConfig.databaseName}
                      />
                      <SecretFieldRow
                        label="DB Username"
                        value={website.dbConfig.username}
                      />
                    </div>
                    <SecretFieldRow
                      label="DB Password"
                      value={website.dbConfig.password}
                      secret
                      forceReveal={revealAllPasswords}
                    />
                    {website.dbConfig.notes && (
                      <SecretFieldRow
                        label="Database Notes"
                        value={website.dbConfig.notes}
                        multiline
                        mono={false}
                      />
                    )}
                  </section>

                  {/* cPanel Credentials */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Server className="h-4 w-4 text-amber-500" />
                      cPanel Access & Password
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <SecretFieldRow
                        label="cPanel URL"
                        value={website.cpanelConfig.url}
                      />
                      <SecretFieldRow
                        label="cPanel Host"
                        value={website.cpanelConfig.host}
                      />
                      <SecretFieldRow
                        label="Port"
                        value={website.cpanelConfig.port}
                      />
                    </div>
                    <SecretFieldRow
                      label="cPanel Username"
                      value={website.cpanelConfig.username}
                    />
                    <SecretFieldRow
                      label="cPanel Password"
                      value={website.cpanelConfig.password}
                      secret
                      forceReveal={revealAllPasswords}
                    />
                    {website.cpanelConfig.notes && (
                      <SecretFieldRow
                        label="cPanel Notes"
                        value={website.cpanelConfig.notes}
                        multiline
                        mono={false}
                      />
                    )}
                  </section>
                </div>
              )}

              {/* TAB 3: INFRA, MAIL (GRAPH/SMTP), CLOUDFLARE TUNNEL, GITHUB */}
              {tab === "infra" && (
                <div className="space-y-5">
                  {/* Graph API / SMTP Config */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        <Mail className="h-4 w-4 text-indigo-500" />
                        Graph API / SMTP Configuration
                      </div>
                      <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[10px] uppercase text-zinc-600 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-300">
                        Mode: {website.mailConfig.mode.replace("_", " ")}
                      </span>
                    </div>

                    <SecretFieldRow
                      label="Sender / From Email"
                      value={website.mailConfig.senderEmail || website.primaryEmail}
                    />

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <SecretFieldRow
                        label="SMTP Host"
                        value={website.mailConfig.smtpHost}
                      />
                      <SecretFieldRow
                        label="SMTP Port"
                        value={website.mailConfig.smtpPort}
                      />
                      <SecretFieldRow
                        label="Encryption"
                        value={website.mailConfig.smtpEncryption}
                      />
                    </div>
                    <SecretFieldRow
                      label="SMTP Username"
                      value={website.mailConfig.smtpUser}
                    />
                    <SecretFieldRow
                      label="SMTP Password"
                      value={website.mailConfig.smtpPassword}
                      secret
                    />

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Graph Tenant ID"
                        value={website.mailConfig.graphTenantId}
                      />
                      <SecretFieldRow
                        label="Graph Client ID"
                        value={website.mailConfig.graphClientId}
                      />
                    </div>
                    <SecretFieldRow
                      label="Graph API Client Secret"
                      value={website.mailConfig.graphClientSecret}
                      secret
                    />
                    {website.mailConfig.notes && (
                      <SecretFieldRow
                        label="Mail / Relay Notes"
                        value={website.mailConfig.notes}
                        multiline
                        mono={false}
                      />
                    )}
                  </section>

                  {/* Cloudflare Tunnel Full Details */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Cloud className="h-4 w-4 text-amber-500" />
                      Cloudflare Tunnel Full Details
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Tunnel ID"
                        value={website.cloudflareConfig.tunnelId}
                      />
                      <SecretFieldRow
                        label="Tunnel Name"
                        value={website.cloudflareConfig.tunnelName}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Hostnames"
                        value={website.cloudflareConfig.hostnames}
                        multiline
                      />
                      <SecretFieldRow
                        label="Mapped Ports"
                        value={website.cloudflareConfig.ports}
                        multiline
                      />
                    </div>
                    <SecretFieldRow
                      label="Tunnel Token / Credentials"
                      value={website.cloudflareConfig.tunnelToken}
                      secret
                    />
                    {website.cloudflareConfig.notes && (
                      <SecretFieldRow
                        label="Cloudflare Tunnel Notes"
                        value={website.cloudflareConfig.notes}
                        multiline
                        mono={false}
                      />
                    )}
                  </section>

                  {/* GitHub Connection */}
                  <section className="space-y-2.5 rounded-xl border border-zinc-200 bg-white shadow-xs p-4 dark:border-white/[0.08] dark:bg-[#111113]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        <GitBranch className="h-4 w-4 text-emerald-500" />
                        GitHub Repository Connection
                      </div>
                      <GithubVisibilityBadge visibility={website.githubConfig.visibility} />
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SecretFieldRow
                        label="Repository"
                        value={website.githubConfig.repo}
                      />
                      <SecretFieldRow
                        label="Branch"
                        value={website.githubConfig.branch}
                      />
                    </div>
                    <SecretFieldRow
                      label="GitHub PAT / SSH Deploy Notes"
                      value={website.githubConfig.tokenOrSshNotes}
                      secret
                      multiline
                    />
                  </section>
                </div>
              )}

              {/* TAB 4: DYNAMIC CUSTOM FIELDS */}
              {tab === "custom" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Dynamic Custom Fields ({website.customFields.length})
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Add unlimited Key : Value or AES-256 encrypted Secret fields to this website.
                      </p>
                    </div>
                  </div>

                  {/* Existing Custom Fields */}
                  {website.customFields.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-300 py-8 text-center text-xs text-zinc-500 dark:border-white/15 dark:text-zinc-400">
                      No custom fields attached yet. Add one below or via Edit Website.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {website.customFields.map((cf) => (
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
                            aria-label={`Delete custom field ${cf.fieldName}`}
                            title="Delete custom field"
                            className="absolute -right-2 -top-2 hidden h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-400 shadow-xs transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 group-hover:inline-flex dark:border-white/15 dark:bg-[#141417] dark:hover:text-red-400"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick-Add Inline Custom Field Form */}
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
                        placeholder="Field Key (e.g. Stripe Webhook Secret)"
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
                        className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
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
                  entityType="website"
                  entityId={website.id}
                  entityName={website.name}
                />
              )}

              {tab === "incidents" && (
                <EntityIncidentTimeline
                  entityType="website"
                  entityId={website.id}
                  entityName={website.name}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
