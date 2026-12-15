"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  Edit3,
  Eye,
  FileText,
  Globe,
  Hash,
  Lock,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { ListDataEntriesResult } from "@/lib/data-entry-service";
import {
  emptyDataEntryForm,
  type DataEntryCategory,
  type DataEntryDetailDTO,
  type DataEntryListItemDTO,
  type DataEntryMutationInput,
  type DataEntryStatus,
} from "@/lib/data-entry-types";
import { cn, formatRelativeTime } from "@/lib/utils";
import { SecretFieldRow } from "@/components/websites/secret-field-row";

interface DataEntryManagerProps {
  initialData: ListDataEntriesResult;
}

const inputCls =
  "w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100";
const labelCls = "block text-[11px] font-medium text-zinc-600 dark:text-zinc-400";

function CategoryBadge({
  category,
  label,
}: {
  category: DataEntryCategory;
  label: string;
}) {
  const cls =
    category === "investors_data"
      ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
      : category === "products_data"
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        cls,
      )}
    >
      {label}
    </span>
  );
}

function EntryStatusBadge({ status }: { status: DataEntryStatus }) {
  const cfg: Record<
    DataEntryStatus,
    { label: string; cls: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    completed: {
      label: "Completed",
      cls: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      icon: CheckCircle2,
    },
    in_progress: {
      label: "In Progress",
      cls: "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
      icon: Clock,
    },
    pending_review: {
      label: "Pending Review",
      cls: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      icon: Clock,
    },
    draft: {
      label: "Draft",
      cls: "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-400",
      icon: FileText,
    },
  };

  const c = cfg[status] ?? cfg.completed;
  const Icon = c.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        c.cls,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {c.label}
    </span>
  );
}

export function DataEntryManager({ initialData }: DataEntryManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState<ListDataEntriesResult>(initialData);
  const [catFilter, setCatFilter] = useState<DataEntryCategory | "all">("all");
  const [statusFilter, setStatusFilter] = useState<DataEntryStatus | "all">("all");
  const [websiteFilter, setWebsiteFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Slide-over Detail
  const [slideoverOpen, setSlideoverOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<DataEntryDetailDTO | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Create / Edit Drawer
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<DataEntryDetailDTO | null>(
    null,
  );
  const [form, setForm] = useState<DataEntryMutationInput>(emptyDataEntryForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const refreshList = useCallback(async () => {
    const res = await fetch("/api/data-entries");
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      setData((await res.json()) as ListDataEntriesResult);
    }
  }, [router]);

  const openDetailById = useCallback(
    async (id: string) => {
      setSlideoverOpen(true);
      setDetailLoading(true);
      setConfirmDelete(false);
      try {
        const res = await fetch(`/api/data-entries/${id}`);
        if (res.status === 401) {
          router.push("/login?reason=locked");
          return;
        }
        if (res.ok) {
          const json = (await res.json()) as { entry: DataEntryDetailDTO };
          setSelectedEntry(json.entry);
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

  const filteredItems = useMemo<DataEntryListItemDTO[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.items.filter((e) => {
      if (catFilter !== "all" && e.entryCategory !== catFilter) return false;
      if (statusFilter !== "all" && e.trackingStatus !== statusFilter)
        return false;
      if (websiteFilter !== "all" && e.websiteId !== websiteFilter) return false;
      if (q) {
        const hay = [e.title, e.websiteName, e.categoryLabel, e.details]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.items, catFilter, statusFilter, websiteFilter, searchQuery]);

  function openCreateDrawer() {
    setEditingEntry(null);
    setForm(emptyDataEntryForm(data.websites[0]?.id));
    setFormError(null);
    setEditorOpen(true);
  }

  function openEditDrawer(entry: DataEntryDetailDTO) {
    setEditingEntry(entry);
    setForm({
      title: entry.title,
      websiteId: entry.websiteId,
      websiteName: entry.websiteName === "Unassigned Website" ? "" : entry.websiteName,
      entryCategory: entry.entryCategory,
      customCategory: entry.customCategory,
      recordCount: entry.recordCount,
      details: entry.details,
      entryDate: entry.entryDateIso || new Date().toISOString().slice(0, 10),
      trackingStatus: entry.trackingStatus,
      notes: entry.notes,
    });
    setFormError(null);
    setEditorOpen(true);
  }

  async function handleEditFromRow(id: string) {
    const res = await fetch(`/api/data-entries/${id}`);
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as { entry: DataEntryDetailDTO };
      openEditDrawer(json.entry);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!form.title.trim()) {
      setFormError("Entry title is required.");
      return;
    }

    setSaving(true);
    try {
      const url = editingEntry
        ? `/api/data-entries/${editingEntry.id}`
        : "/api/data-entries";
      const method = editingEntry ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error || "Failed to save entry.");
        return;
      }
      setEditorOpen(false);
      setEditingEntry(null);
      setSelectedEntry(json.entry);
      setSlideoverOpen(true);
      await refreshList();
      showToast(
        editingEntry ? "Data entry updated." : "Admin panel data entry logged.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/data-entries/${id}`, { method: "DELETE" });
    if (res.status === 401) {
      router.push("/login?reason=locked");
      return;
    }
    if (res.ok) {
      setSlideoverOpen(false);
      setSelectedEntry(null);
      await refreshList();
      showToast("Data entry deleted.");
    }
  }

  const catTabs: Array<{
    key: DataEntryCategory | "all";
    label: string;
    count: number;
  }> = [
    { key: "all", label: "All", count: data.summary.totalEntries },
    {
      key: "investors_data",
      label: "Investors Data",
      count: data.summary.investorsCount,
    },
    {
      key: "products_data",
      label: "Products Data",
      count: data.summary.productsCount,
    },
    { key: "custom", label: "Custom", count: data.summary.customCount },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-white/[0.08]">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Admin Panel Operations Log • Encrypted Notes
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Admin Panel Data Entry Tracker
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Track manual Investors Data, Products Data, and custom admin panel uploads across your websites.
          </p>
        </div>

        <button
          type="button"
          data-testid="add-data-entry-btn"
          onClick={openCreateDrawer}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
        >
          <Plus className="h-4 w-4" />
          Log Data Entry
        </button>
      </div>

      {/* Mini KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total Entries", value: data.summary.totalEntries },
          {
            label: "Records Logged",
            value: data.summary.totalRecords.toLocaleString(),
          },
          { label: "Investors Batches", value: data.summary.investorsCount },
          { label: "Products Batches", value: data.summary.productsCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-white/[0.08] dark:bg-[#111113]"
          >
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {stat.label}
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 dark:text-zinc-50">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-white p-1 dark:border-white/[0.08] dark:bg-[#111113]">
            {catTabs.map((t) => {
              const active = catFilter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setCatFilter(t.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                    active
                      ? "bg-zinc-900 text-white dark:bg-white/12 dark:text-white"
                      : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400",
                  )}
                >
                  <span>{t.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                      active
                        ? "bg-white/15 text-white"
                        : "bg-zinc-100 text-zinc-500 dark:bg-white/[0.06] dark:text-zinc-400",
                    )}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as DataEntryStatus | "all")
            }
            aria-label="Filter by status"
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-700 outline-none dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-200"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="in_progress">In Progress</option>
            <option value="pending_review">Pending Review</option>
            <option value="draft">Draft</option>
          </select>

          {data.websites.length > 0 && (
            <select
              value={websiteFilter}
              onChange={(e) => setWebsiteFilter(e.target.value)}
              aria-label="Filter by website"
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-700 outline-none dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-200"
            >
              <option value="all">All Websites</option>
              {data.websites.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search entries, website, category..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 outline-none focus:border-indigo-500 dark:border-white/[0.08] dark:bg-[#111113] dark:text-zinc-100"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs dark:border-white/[0.08] dark:bg-[#111113]">
        {filteredItems.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-white/10 dark:bg-[#09090B]">
              <Database className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {data.summary.totalEntries === 0
                ? "No admin panel data entries logged yet"
                : "No entries match your active filters"}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
              Log Investors Data, Products Data, or custom batches uploaded to any website admin panel.
            </p>
            {data.summary.totalEntries === 0 && (
              <button
                type="button"
                onClick={openCreateDrawer}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              >
                <Plus className="h-3.5 w-3.5" />
                Log First Data Entry
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-white/[0.08] dark:bg-white/[0.02] dark:text-zinc-400">
                  <th className="px-4 py-3">Entry &amp; Details</th>
                  <th className="px-4 py-3">Website</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Records</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                {filteredItems.map((entry) => (
                  <tr
                    key={entry.id}
                    onClick={() => void openDetailById(entry.id)}
                    className="group cursor-pointer transition hover:bg-zinc-50/90 dark:hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3.5">
                      <div className="max-w-[260px]">
                        <p className="truncate font-semibold text-zinc-900 group-hover:text-indigo-600 dark:text-zinc-100 dark:group-hover:text-indigo-400">
                          {entry.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                          {entry.details || "—"}
                        </p>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                        <Globe className="h-3.5 w-3.5 text-zinc-400" />
                        {entry.websiteName}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <CategoryBadge
                        category={entry.entryCategory}
                        label={entry.categoryLabel}
                      />
                    </td>

                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        <Hash className="h-3 w-3 text-zinc-400" />
                        {entry.recordCount.toLocaleString()}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                      {entry.entryDateIso}
                    </td>

                    <td className="px-4 py-3.5">
                      <EntryStatusBadge status={entry.trackingStatus} />
                    </td>

                    <td
                      className="px-4 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openDetailById(entry.id)}
                          title="Inspect Entry"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleEditFromRow(entry.id)}
                          title="Edit Entry"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete entry "${entry.title}"?`)) {
                              void handleDelete(entry.id);
                            }
                          }}
                          title="Delete Entry"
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
          aria-label="Data Entry Details"
          className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={() => setSlideoverOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D0D0F]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-6 py-4 dark:border-white/[0.08]">
              {detailLoading || !selectedEntry ? (
                <div className="h-6 w-48 animate-pulse rounded bg-zinc-200 dark:bg-white/10" />
              ) : (
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-semibold text-zinc-900 dark:text-zinc-50">
                      {selectedEntry.title}
                    </h3>
                    <CategoryBadge
                      category={selectedEntry.entryCategory}
                      label={selectedEntry.categoryLabel}
                    />
                  </div>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {selectedEntry.websiteName} • Logged{" "}
                    {formatRelativeTime(selectedEntry.updatedAt)}
                  </p>
                </div>
              )}

              <div className="flex shrink-0 items-center gap-1.5">
                {selectedEntry && !detailLoading && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditDrawer(selectedEntry)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    {confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => void handleDelete(selectedEntry.id)}
                        className="inline-flex h-8 items-center rounded-lg bg-red-600 px-2.5 text-xs font-medium text-white"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        aria-label="Delete data entry"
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
              {selectedEntry && !detailLoading && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
                      <p className="text-[11px] text-zinc-500">Record Count</p>
                      <p className="mt-1 font-mono text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
                        {selectedEntry.recordCount.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
                      <p className="text-[11px] text-zinc-500">Entry Date &amp; Status</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-zinc-800 dark:text-zinc-200">
                          <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                          {selectedEntry.entryDateIso}
                        </span>
                        <EntryStatusBadge status={selectedEntry.trackingStatus} />
                      </div>
                    </div>
                  </div>

                  <SecretFieldRow
                    label="Website"
                    value={
                      selectedEntry.websiteUrl
                        ? `${selectedEntry.websiteName} (${selectedEntry.websiteUrl})`
                        : selectedEntry.websiteName
                    }
                    mono={false}
                  />

                  <SecretFieldRow
                    label="Record Details / Breakdown"
                    value={selectedEntry.details}
                    multiline
                    mono={false}
                    emptyPlaceholder="No breakdown details added."
                  />

                  <SecretFieldRow
                    label="Encrypted Operational Notes"
                    value={selectedEntry.notes}
                    secret={false}
                    multiline
                    mono={false}
                    emptyPlaceholder="No encrypted notes recorded."
                  />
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
          aria-label={editingEntry ? "Edit Data Entry" : "Log Data Entry"}
          className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
          onClick={() => setEditorOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D0D0F]"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-white/[0.08]">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                  {editingEntry
                    ? "Edit Admin Panel Data Entry"
                    : "Log Admin Panel Data Entry"}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Notes are encrypted at rest with AES-256-GCM.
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

              <div className="space-y-1">
                <label className={labelCls}>Entry Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Q4 Investors Deck & Cap Table Import"
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className={labelCls}>Linked Website</label>
                  <select
                    value={form.websiteId ?? ""}
                    onChange={(e) => {
                      const id = e.target.value || null;
                      const match = data.websites.find((w) => w.id === id);
                      setForm({
                        ...form,
                        websiteId: id,
                        websiteName: match?.name ?? form.websiteName,
                      });
                    }}
                    className={inputCls}
                  >
                    <option value="">— Manual / Unlinked Website —</option>
                    {data.websites.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.url})
                      </option>
                    ))}
                  </select>
                </div>

                {!form.websiteId && (
                  <div className="space-y-1">
                    <label className={labelCls}>Website Name (Manual)</label>
                    <input
                      type="text"
                      value={form.websiteName}
                      onChange={(e) =>
                        setForm({ ...form, websiteName: e.target.value })
                      }
                      placeholder="e.g. Investor Portal"
                      className={inputCls}
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className={labelCls}>Entry Date *</label>
                  <input
                    type="date"
                    required
                    value={form.entryDate}
                    onChange={(e) =>
                      setForm({ ...form, entryDate: e.target.value })
                    }
                    className={cn(inputCls, "font-mono")}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className={labelCls}>Category</label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-white/10 dark:bg-[#09090B]">
                  {(
                    [
                      { key: "investors_data", label: "Investors Data" },
                      { key: "products_data", label: "Products Data" },
                      { key: "custom", label: "Custom Type" },
                    ] as Array<{ key: DataEntryCategory; label: string }>
                  ).map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setForm({ ...form, entryCategory: c.key })}
                      className={cn(
                        "rounded-md py-1.5 text-[11px] font-medium transition",
                        form.entryCategory === c.key
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-white/12 dark:text-white"
                          : "text-zinc-500 dark:text-zinc-400",
                      )}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {form.entryCategory === "custom" && (
                <div className="space-y-1">
                  <label className={labelCls}>Custom Category Name</label>
                  <input
                    type="text"
                    value={form.customCategory}
                    onChange={(e) =>
                      setForm({ ...form, customCategory: e.target.value })
                    }
                    placeholder="e.g. Partners Data, Press Releases, Pricing Catalog"
                    className={inputCls}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className={labelCls}>Record Count</label>
                  <input
                    type="number"
                    min={0}
                    value={form.recordCount}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        recordCount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className={cn(inputCls, "font-mono")}
                  />
                </div>

                <div className="space-y-1">
                  <label className={labelCls}>Status</label>
                  <select
                    value={form.trackingStatus}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        trackingStatus: e.target.value as DataEntryStatus,
                      })
                    }
                    className={inputCls}
                  >
                    <option value="completed">Completed</option>
                    <option value="in_progress">In Progress</option>
                    <option value="pending_review">Pending Review</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className={labelCls}>Record Count / Batch Details</label>
                <textarea
                  rows={3}
                  value={form.details}
                  onChange={(e) => setForm({ ...form, details: e.target.value })}
                  placeholder="e.g. Uploaded 142 SKUs with pricing tiers and 18 investor PDF reports to /admin/catalog"
                  className={inputCls}
                />
              </div>

              <div className="space-y-1">
                <label className={labelCls}>
                  Confidential Notes (AES-256 Encrypted)
                </label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Verification checksums, approver name, rollback notes..."
                  className={inputCls}
                />
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-6 py-3.5 dark:border-white/[0.08] dark:bg-[#111113]">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
                <Lock className="h-3 w-3 text-emerald-500" />
                AES-256-GCM notes encryption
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
                  {saving ? "Saving..." : editingEntry ? "Save Changes" : "Save Entry"}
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
