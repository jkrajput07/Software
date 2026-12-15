"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Cpu,
  Eye,
  EyeOff,
  HardDrive,
  Lock,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  HARDWARE_STATUSES,
  HARDWARE_TYPES,
  type HardwareDetailDTO,
  type HardwareStatus,
  type HardwareSummaryDTO,
  type HardwareType,
} from "@/lib/hardware-types";

export function HardwareManager() {
  const [assets, setAssets] = useState<HardwareSummaryDTO[]>([]);
  const [selected, setSelected] = useState<HardwareDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<HardwareType | "all">("all");
  const [revealPassword, setRevealPassword] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [assetType, setAssetType] = useState<HardwareType>("server");
  const [status, setStatus] = useState<HardwareStatus>("active");
  const [ipAddress, setIpAddress] = useState("");
  const [location, setLocation] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [model, setModel] = useState("");
  const [adminUrl, setAdminUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [customFields, setCustomFields] = useState<Array<{ key: string; value: string }>>([
    { key: "", value: "" },
  ]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (typeFilter !== "all") params.set("type", typeFilter);
      const res = await fetch(`/api/hardware?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setAssets(data.assets ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter]);

  useEffect(() => {
    const t = setTimeout(fetchList, 150);
    return () => clearTimeout(t);
  }, [fetchList]);

  async function selectAsset(id: string) {
    setRevealPassword(false);
    const res = await fetch(`/api/hardware/${id}`);
    if (res.ok) {
      const data = await res.json();
      setSelected(data.asset);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Device name is required.");
      return;
    }
    setSaving(true);
    try {
      const cleanedFields = customFields.filter((f) => f.key.trim());
      const res = await fetch("/api/hardware", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          assetType,
          status,
          ipAddress: ipAddress.trim() || null,
          location: location.trim() || null,
          manufacturer: manufacturer.trim() || null,
          model: model.trim() || null,
          adminUrl: adminUrl.trim() || null,
          username: username.trim() || null,
          password: password || null,
          customFields: cleanedFields,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save hardware asset");
        return;
      }
      setShowForm(false);
      setName("");
      setIpAddress("");
      setLocation("");
      setManufacturer("");
      setModel("");
      setAdminUrl("");
      setUsername("");
      setPassword("");
      setCustomFields([{ key: "", value: "" }]);
      await fetchList();
      setSelected(data.asset);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/hardware/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (selected?.id === id) setSelected(null);
      await fetchList();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
            <HardDrive className="h-5 w-5 text-sky-400" />
            Hardware &amp; Local Network Inventory
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Track company servers, local static IPs, routers/firewalls, NAS drives, encrypted credentials, and dynamic custom fields.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Cancel" : "Add Device"}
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
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Device Name (e.g. Rack-01 Firewall)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value as HardwareType)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {HARDWARE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.toUpperCase()}
                </option>
              ))}
            </select>
            <input
              value={ipAddress}
              onChange={(e) => setIpAddress(e.target.value)}
              placeholder="Static LAN IP (e.g. 192.168.1.1)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            />
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as HardwareStatus)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {HARDWARE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location (e.g. Server Room Rack B)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <input
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
              placeholder="Manufacturer (e.g. Synology, Ubiquiti)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Model (e.g. DS923+, UDM Pro)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              value={adminUrl}
              onChange={(e) => setAdminUrl(e.target.value)}
              placeholder="Admin UI URL (encrypted)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            />
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Admin Username (encrypted)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Admin Password (encrypted)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Dynamic Custom Fields (VLAN, MAC, RAID, iDRAC, etc.)
              </label>
              <button
                type="button"
                onClick={() =>
                  setCustomFields((prev) => [...prev, { key: "", value: "" }])
                }
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                + Add Field
              </button>
            </div>
            {customFields.map((f, idx) => (
              <div key={idx} className="grid grid-cols-2 gap-2">
                <input
                  value={f.key}
                  onChange={(e) => {
                    const next = [...customFields];
                    next[idx] = { ...next[idx], key: e.target.value };
                    setCustomFields(next);
                  }}
                  placeholder="Field Key (e.g. VLAN)"
                  className="rounded border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
                <input
                  value={f.value}
                  onChange={(e) => {
                    const next = [...customFields];
                    next[idx] = { ...next[idx], value: e.target.value };
                    setCustomFields(next);
                  }}
                  placeholder="Value (e.g. VLAN 20 - Mgmt)"
                  className="rounded border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Encrypting..." : "Save Device"}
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
            placeholder="Search by device name, IP, location, or model..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as HardwareType | "all")}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Device Types</option>
          {HARDWARE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          {loading ? (
            <p className="text-xs text-[var(--text-muted)]">Loading hardware...</p>
          ) : assets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
              No hardware or network devices recorded yet.
            </div>
          ) : (
            assets.map((a) => (
              <div
                key={a.id}
                onClick={() => selectAsset(a.id)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 transition ${
                  selected?.id === a.id
                    ? "border-[var(--accent)] bg-[var(--accent)]/5"
                    : "border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {a.name}
                    </span>
                    <span className="rounded bg-slate-500/15 px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                      {a.assetType}
                    </span>
                  </div>
                  <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                    {a.ipAddress || "No static IP"} {a.location ? `· ${a.location}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(a.id);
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
          {selected ? (
            <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                  <Lock className="h-4 w-4 text-emerald-500" />
                  {selected.name}
                </h2>
                <p className="font-mono text-xs text-[var(--text-muted)]">
                  {selected.assetType.toUpperCase()} · {selected.ipAddress || "No IP"}{" "}
                  {selected.manufacturer ? `· ${selected.manufacturer} ${selected.model ?? ""}` : ""}
                </p>
              </div>

              {(selected.adminUrl || selected.username || selected.password) && (
                <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-xs">
                  <p className="font-semibold text-[var(--text-secondary)]">
                    Encrypted Device Credentials
                  </p>
                  {selected.adminUrl && (
                    <p className="font-mono text-[var(--text-primary)]">
                      URL: {selected.adminUrl}
                    </p>
                  )}
                  {selected.username && (
                    <p className="font-mono text-[var(--text-primary)]">
                      User: {selected.username}
                    </p>
                  )}
                  {selected.password && (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[var(--text-primary)]">
                        Pass: {revealPassword ? selected.password : "••••••••••••"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRevealPassword((r) => !r)}
                        className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {revealPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {selected.customFields.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Custom Fields
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {selected.customFields.map((f, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-2.5 text-xs"
                      >
                        <span className="text-[var(--text-muted)]">{f.key}: </span>
                        <span className="font-mono text-[var(--text-primary)]">{f.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-10 text-center text-xs text-[var(--text-muted)]">
              Select a hardware device to view encrypted credentials and custom fields.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
