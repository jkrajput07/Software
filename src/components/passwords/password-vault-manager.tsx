"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { ListPasswordsResult } from "@/lib/password-service";
import type { PasswordHealthReport } from "@/lib/password-health";
import {
  emptyPasswordForm,
  PASSWORD_CATEGORIES,
  PASSWORD_CATEGORY_LABELS,
  type PasswordCategory,
  type PasswordDetailDTO,
  type PasswordListItemDTO,
  type PasswordMutationInput,
} from "@/lib/password-types";
import { cn, formatRelativeTime } from "@/lib/utils";
import { SecretFieldRow } from "@/components/websites/secret-field-row";

interface PasswordVaultManagerProps {
  initialData: ListPasswordsResult;
}

const inputCls =
  "w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100";
const labelCls = "block text-[11px] font-medium text-zinc-600 dark:text-zinc-400";

function generateStrongPassword(length = 22): string {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function PasswordVaultManager({
  initialData,
}: PasswordVaultManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState<ListPasswordsResult>(initialData);
  const [catFilter, setCatFilter] = useState<PasswordCategory | "all">("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Slide-over Detail
  const [slideoverOpen, setSlideoverOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<PasswordDetailDTO | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Create / Edit Drawer
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PasswordDetailDTO | null>(
    null,
  );
  const [form, setForm] = useState<PasswordMutationInput>(emptyPasswordForm());
  const [showSecretInput, setShowSecretInput] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [health, setHealth] = useState<PasswordHealthReport | null>(null);

  const loadHealth = useCallback(async () => {
    const res = await fetch("/api/passwords/health");
    if (res.ok) {
      const json = (await res.json()) as { health: PasswordHealthReport };
      setHealth(json.health);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const refreshList = useCallback(async () => {
    const res = await fetch("/api/passwords");
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      setData((await res.json()) as ListPasswordsResult);
      void loadHealth();
    }
  }, [router]);

  const openDetailById = useCallback(
    async (id: string) => {
      setSlideoverOpen(true);
      setDetailLoading(true);
      setConfirmDelete(false);
      try {
        const res = await fetch(`/api/passwords/${id}`);
        if (res.status === 401) {
          router.push("/login?reason=locked");
          return;
        }
        if (res.ok) {
          const json = (await res.json()) as { password: PasswordDetailDTO };
          setSelectedItem(json.password);
        } else {
          setSlideoverOpen(false);
        }
      } finally {
        setDetailLoading(false);
      }
    },
    [router],
  );

  useEffect(() => {
    const selectId = searchParams.get("select");
    if (selectId) void openDetailById(selectId);
  }, [searchParams, openDetailById]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editorOpen) setEditorOpen(false);
        else if (slideoverOpen) setSlideoverOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editorOpen, slideoverOpen]);

  const filteredItems = useMemo<PasswordListItemDTO[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.items.filter((item) => {
      if (catFilter !== "all" && item.category !== catFilter) return false;
      if (favoritesOnly && !item.favorite) return false;
      if (q) {
        const hay = [
          item.title,
          item.url,
          item.categoryLabel,
          item.websiteName ?? "",
          item.softwareName ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.items, catFilter, favoritesOnly, searchQuery]);

  async function handleQuickCopySecret(item: PasswordListItemDTO) {
    const res = await fetch(`/api/passwords/${item.id}`);
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (!res.ok) return;
    const json = (await res.json()) as { password: PasswordDetailDTO };
    await navigator.clipboard.writeText(json.password.secret);
    setCopiedId(item.id);
    showToast(`Copied secret for "${item.title}" (auto-clears in 30s).`);
    setTimeout(() => setCopiedId(null), 1800);
    setTimeout(() => {
      navigator.clipboard.writeText("").catch(() => {});
    }, 30000);
  }

  async function handleToggleFavorite(id: string) {
    const res = await fetch(`/api/passwords/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toggleFavorite: true }),
    });
    if (res.ok) {
      await refreshList();
      if (selectedItem?.id === id) {
        void openDetailById(id);
      }
    }
  }

  function openCreateDrawer() {
    setEditingItem(null);
    setForm(emptyPasswordForm());
    setShowSecretInput(false);
    setFormError(null);
    setEditorOpen(true);
  }

  function openEditDrawer(item: PasswordDetailDTO) {
    setEditingItem(item);
    setForm({
      title: item.title,
      category: item.category,
      url: item.url,
      username: item.username,
      secret: item.secret,
      totpSeed: item.totpSeed,
      notes: item.notes,
      websiteId: item.websiteId,
      softwareId: item.softwareId,
      favorite: item.favorite,
    });
    setShowSecretInput(false);
    setFormError(null);
    setEditorOpen(true);
  }

  async function handleEditFromRow(id: string) {
    const res = await fetch(`/api/passwords/${id}`);
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as { password: PasswordDetailDTO };
      openEditDrawer(json.password);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!form.title.trim() || !form.secret) {
      setFormError("Title and Password / Secret are required.");
      return;
    }

    setSaving(true);
    try {
      const url = editingItem
        ? `/api/passwords/${editingItem.id}`
        : "/api/passwords";
      const method = editingItem ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error || "Failed to save password.");
        return;
      }

      setEditorOpen(false);
      setEditingItem(null);
      setSelectedItem(json.password);
      setSlideoverOpen(true);
      await refreshList();
      showToast(
        editingItem
          ? `Updated "${json.password.title}" (re-encrypted).`
          : `Saved "${json.password.title}" to AES-256 vault.`,
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/passwords/${id}`, { method: "DELETE" });
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      setSlideoverOpen(false);
      setSelectedItem(null);
      await refreshList();
      showToast("Vault item deleted.");
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-white/[0.08]">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Zero-Knowledge Credential Store • AES-256-GCM
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Manual Password Vault
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Store, categorize, reveal, and one-click copy standalone logins, API keys, SSH keys, database secrets, and custom encrypted notes.
          </p>
        </div>

        <button
          type="button"
          data-testid="add-password-btn"
          onClick={openCreateDrawer}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
        >
          <Plus className="h-4 w-4" />
          Add Password
        </button>
      </div>

      {/* Password Health & Secret Rotation Summary */}
      {health && health.total > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Vault Health Score
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 dark:text-zinc-50">
              {health.overallScore}%
            </p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
              {health.strongCount} strong · {health.fairCount} fair
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Weak Passwords
            </p>
            <p
              className={cn(
                "mt-1 font-mono text-xl font-semibold",
                health.weakCount > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400",
              )}
            >
              {health.weakCount}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {health.weakCount > 0 ? "Needs stronger entropy" : "All meet baseline"}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Duplicate Secrets
            </p>
            <p
              className={cn(
                "mt-1 font-mono text-xl font-semibold",
                health.duplicateItemsCount > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400",
              )}
            >
              {health.duplicateItemsCount}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {health.duplicateGroupsCount} reused group{health.duplicateGroupsCount === 1 ? "" : "s"}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Rotation Reminders
            </p>
            <p
              className={cn(
                "mt-1 font-mono text-xl font-semibold",
                health.rotationOverdue180Count > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : health.rotationDue90Count > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400",
              )}
            >
              {health.rotationDue90Count + health.rotationOverdue180Count}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {health.rotationOverdue180Count} &gt;180d · {health.rotationDue90Count} &gt;90d
            </p>
          </div>
        </div>
      )}

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200 bg-white p-1 dark:border-white/[0.08] dark:bg-[#111113]">
            <button
              type="button"
              onClick={() => setCatFilter("all")}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                catFilter === "all"
                  ? "bg-zinc-900 text-white dark:bg-white/12 dark:text-white"
                  : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400",
              )}
            >
              All
              <span className="font-mono text-[10px] opacity-75">
                {data.counts.all}
              </span>
            </button>
            {PASSWORD_CATEGORIES.map((cat) => {
              const active = catFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                    active
                      ? "bg-zinc-900 text-white dark:bg-white/12 dark:text-white"
                      : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400",
                  )}
                >
                  {PASSWORD_CATEGORY_LABELS[cat]}
                  {data.counts.byCategory[cat] > 0 && (
                    <span className="font-mono text-[10px] opacity-75">
                      {data.counts.byCategory[cat]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition",
              favoritesOnly
                ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "border-zinc-200 bg-white text-zinc-600 dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-400",
            )}
          >
            <Star className={cn("h-3.5 w-3.5", favoritesOnly && "fill-current")} />
            Favorites ({data.counts.favorites})
          </button>
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search title, URL, category, asset..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 outline-none focus:border-indigo-500 dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-100"
          />
        </div>
      </div>

      {/* Vault Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs dark:border-white/[0.08] dark:bg-[#111113]">
        {filteredItems.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-white/10 dark:bg-[#09090B]">
              <KeyRound className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {data.counts.all === 0
                ? "Password Vault is empty"
                : "No vault items match your filters"}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
              Add standalone passwords, API keys, SSH keys, or database credentials encrypted at rest with AES-256-GCM.
            </p>
            {data.counts.all === 0 && (
              <button
                type="button"
                onClick={openCreateDrawer}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              >
                <Plus className="h-3.5 w-3.5" />
                Add First Password
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-white/[0.08] dark:bg-white/[0.02] dark:text-zinc-400">
                  <th className="w-10 px-3 py-3"></th>
                  <th className="px-4 py-3">Title &amp; Target</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Linked Asset</th>
                  <th className="px-4 py-3">Secret</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                {filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => void openDetailById(item.id)}
                    className="group cursor-pointer transition hover:bg-zinc-50/90 dark:hover:bg-white/[0.03]"
                  >
                    <td
                      className="px-3 py-3.5 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(item.id)}
                        aria-label="Toggle favorite"
                        className={cn(
                          "transition",
                          item.favorite
                            ? "text-amber-500"
                            : "text-zinc-300 hover:text-amber-400 dark:text-zinc-600",
                        )}
                      >
                        <Star
                          className={cn(
                            "h-4 w-4",
                            item.favorite && "fill-current",
                          )}
                        />
                      </button>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="max-w-[260px]">
                        <p className="truncate font-semibold text-zinc-900 group-hover:text-indigo-600 dark:text-zinc-100 dark:group-hover:text-indigo-400">
                          {item.title}
                        </p>
                        {item.url && (
                          <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-400">
                            {item.url}
                          </p>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-200">
                        {item.categoryLabel}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-zinc-500 dark:text-zinc-400">
                      {item.websiteName || item.softwareName || "Standalone"}
                    </td>

                    <td
                      className="px-4 py-3.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => void handleQuickCopySecret(item)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition",
                          copiedId === item.id
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-300 dark:hover:bg-white/10",
                        )}
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="h-3 w-3" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Lock className="h-3 w-3 text-indigo-500" />
                            <span>••••••••</span>
                            <Copy className="h-3 w-3 opacity-60" />
                          </>
                        )}
                      </button>
                    </td>

                    <td className="px-4 py-3.5 font-mono text-[11px] text-zinc-400">
                      {formatRelativeTime(item.updatedAt)}
                    </td>

                    <td
                      className="px-4 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openDetailById(item.id)}
                          title="Reveal & View Details"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleEditFromRow(item.id)}
                          title="Edit Password"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Permanently delete "${item.title}" from the Password Vault?`,
                              )
                            ) {
                              void handleDelete(item.id);
                            }
                          }}
                          title="Delete Password"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:border-red-500/40 hover:text-red-500 dark:border-white/10 dark:bg-[#09090B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Slide-over Detail View */}
      {slideoverOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Password Vault Details"
          className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={() => setSlideoverOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D0D0F]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-6 py-4 dark:border-white/[0.08]">
              {detailLoading || !selectedItem ? (
                <div className="h-6 w-48 animate-pulse rounded bg-zinc-200 dark:bg-white/10" />
              ) : (
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-base font-semibold text-zinc-900 dark:text-zinc-50">
                      {selectedItem.title}
                    </h3>
                    <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300">
                      {selectedItem.categoryLabel}
                    </span>
                  </div>
                  {selectedItem.url && (
                    <a
                      href={
                        /^https?:\/\//i.test(selectedItem.url)
                          ? selectedItem.url
                          : `https://${selectedItem.url}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {selectedItem.url}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              <div className="flex shrink-0 items-center gap-1.5">
                {selectedItem && !detailLoading && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditDrawer(selectedItem)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    {confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => void handleDelete(selectedItem.id)}
                        className="inline-flex h-8 items-center rounded-lg bg-red-600 px-2.5 text-xs font-medium text-white"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        aria-label="Delete password"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-red-500/40 hover:text-red-500 dark:border-white/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSlideoverOpen(false)}
                  aria-label="Close slide-over"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 dark:border-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {selectedItem && !detailLoading && (
                <>
                  <div className="flex items-center gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] px-3.5 py-2.5 text-xs text-indigo-700 dark:text-indigo-300">
                    <Shield className="h-4 w-4 shrink-0" />
                    <span>
                      Decrypted on demand using your active session DEK. Click Copy anytime without exposing on screen.
                    </span>
                  </div>

                  <SecretFieldRow
                    label="Username / Email / Key ID"
                    value={selectedItem.username}
                  />
                  <SecretFieldRow
                    label="Password / Secret"
                    value={selectedItem.secret}
                    secret
                    multiline={selectedItem.secret.includes("\n")}
                  />
                  {selectedItem.totpSeed && (
                    <SecretFieldRow
                      label="Item TOTP Seed (2FA)"
                      value={selectedItem.totpSeed}
                      secret
                    />
                  )}
                  <SecretFieldRow
                    label="Custom Notes"
                    value={selectedItem.notes}
                    multiline
                    mono={false}
                    emptyPlaceholder="No custom notes."
                  />

                  <div className="grid grid-cols-2 gap-2.5 text-xs text-zinc-500">
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-white/[0.07] dark:bg-[#111113]">
                      <p className="text-[11px]">Linked Website</p>
                      <p className="mt-1 font-medium text-zinc-800 dark:text-zinc-200">
                        {selectedItem.websiteName || "None"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-white/[0.07] dark:bg-[#111113]">
                      <p className="text-[11px]">Linked Software</p>
                      <p className="mt-1 font-medium text-zinc-800 dark:text-zinc-200">
                        {selectedItem.softwareName || "None"}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Drawer */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? "Edit Password" : "Add Password"}
          className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
          onClick={() => setEditorOpen(false)}
        >
          <form
            onSubmit={handleSave}
            autoComplete="off"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D0D0F]"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-white/[0.08]">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                  {editingItem ? "Edit Vault Entry" : "Add Password to Vault"}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Username, secret, TOTP seed, and notes are individually encrypted with AES-256-GCM.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 dark:border-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {formError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-2">
                  <label className={labelCls}>Title *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. AWS Production Root / Cloudflare API Token"
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label className={labelCls}>Category</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        category: e.target.value as PasswordCategory,
                      })
                    }
                    className={inputCls}
                  >
                    {PASSWORD_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {PASSWORD_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className={labelCls}>URL / Target Host</label>
                  <input
                    type="text"
                    value={form.url}
                    onChange={(e) => setForm({ ...form, url: e.target.value })}
                    placeholder="https://console.aws.amazon.com"
                    className={cn(inputCls, "font-mono")}
                  />
                </div>
                <div className="space-y-1">
                  <label className={labelCls}>Username / Email / Key ID</label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) =>
                      setForm({ ...form, username: e.target.value })
                    }
                    placeholder="admin@company.com"
                    className={cn(inputCls, "font-mono")}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className={labelCls}>Password / Secret *</label>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showSecretInput ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      value={form.secret}
                      onChange={(e) =>
                        setForm({ ...form, secret: e.target.value })
                      }
                      placeholder="Enter password, token, or secret"
                      className={cn(inputCls, "pr-9 font-mono")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecretInput((v) => !v)}
                      aria-label="Toggle secret visibility"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                    >
                      {showSecretInput ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setForm({ ...form, secret: generateStrongPassword(22) });
                      setShowSecretInput(true);
                    }}
                    title="Generate strong 22-char password"
                    className="inline-flex h-[34px] items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Generate
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className={labelCls}>
                  Optional Item 2FA / TOTP Seed (AES-256 Encrypted)
                </label>
                <input
                  type="text"
                  value={form.totpSeed}
                  onChange={(e) =>
                    setForm({ ...form, totpSeed: e.target.value })
                  }
                  placeholder="Optional Base32 TOTP secret"
                  className={cn(inputCls, "font-mono")}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className={labelCls}>Link to Website (Optional)</label>
                  <select
                    value={form.websiteId ?? ""}
                    onChange={(e) =>
                      setForm({ ...form, websiteId: e.target.value || null })
                    }
                    className={inputCls}
                  >
                    <option value="">None (Standalone)</option>
                    {data.websites.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className={labelCls}>Link to Software (Optional)</label>
                  <select
                    value={form.softwareId ?? ""}
                    onChange={(e) =>
                      setForm({ ...form, softwareId: e.target.value || null })
                    }
                    className={inputCls}
                  >
                    <option value="">None (Standalone)</option>
                    {data.softwareList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className={labelCls}>
                  Custom Notes (AES-256 Encrypted)
                </label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Security questions, IP allowlist, rotation schedule, recovery instructions..."
                  className={inputCls}
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={form.favorite}
                  onChange={(e) =>
                    setForm({ ...form, favorite: e.target.checked })
                  }
                  className="h-4 w-4 accent-amber-500"
                />
                <Star className="h-3.5 w-3.5 text-amber-500" />
                Pin as Favorite
              </label>
            </div>

            <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-6 py-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
                <Lock className="h-3 w-3 text-emerald-500" />
                AES-256-GCM encrypted at rest
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 dark:border-white/10 dark:bg-transparent dark:text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Encrypting..." : editingItem ? "Save Changes" : "Save Secret"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-emerald-500/35 bg-zinc-950 px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
