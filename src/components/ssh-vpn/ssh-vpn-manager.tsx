"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  Search,
  Terminal,
  Trash2,
  Upload,
} from "lucide-react";
import {
  SSH_AUTH_TYPES,
  SSH_VPN_PROFILE_TYPES,
  type SshAuthType,
  type SshVpnDetailDTO,
  type SshVpnProfileType,
  type SshVpnSummaryDTO,
} from "@/lib/ssh-vpn-types";

export function SshVpnManager() {
  const [profiles, setProfiles] = useState<SshVpnSummaryDTO[]>([]);
  const [selected, setSelected] = useState<SshVpnDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<SshVpnProfileType | "all">("all");
  const [revealKey, setRevealKey] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [profileType, setProfileType] = useState<SshVpnProfileType>("ssh");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("22");
  const [username, setUsername] = useState("root");
  const [authType, setAuthType] = useState<SshAuthType>("key");
  const [privateKey, setPrivateKey] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [vpnConfig, setVpnConfig] = useState("");
  const [jumpHost, setJumpHost] = useState("");
  const [notes, setNotes] = useState("");

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (typeFilter !== "all") params.set("type", typeFilter);
      const res = await fetch(`/api/ssh-vpn?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setProfiles(data.profiles ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter]);

  useEffect(() => {
    const t = setTimeout(fetchList, 150);
    return () => clearTimeout(t);
  }, [fetchList]);

  async function selectProfile(id: string) {
    setRevealKey(false);
    const res = await fetch(`/api/ssh-vpn/${id}`);
    if (res.ok) {
      const data = await res.json();
      setSelected(data.profile);
    }
  }

  function handleFileUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    target: "key" | "vpn",
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      if (target === "key") setPrivateKey(text);
      else setVpnConfig(text);
    };
    reader.readAsText(file);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !host.trim()) {
      setError("Profile name and host are required.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/ssh-vpn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          profileType,
          host: host.trim(),
          port: Number.parseInt(port, 10) || 22,
          username: username.trim() || null,
          authType,
          privateKey: privateKey.trim() || null,
          passphrase: passphrase.trim() || null,
          vpnConfig: vpnConfig.trim() || null,
          jumpHost: jumpHost.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save profile");
        return;
      }
      setShowForm(false);
      setName("");
      setHost("");
      setPrivateKey("");
      setPassphrase("");
      setVpnConfig("");
      setNotes("");
      await fetchList();
      setSelected(data.profile);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/ssh-vpn/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (selected?.id === id) setSelected(null);
      await fetchList();
    }
  }

  async function copyText(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  }

  function downloadText(filename: string, content: string) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
            <KeyRound className="h-5 w-5 text-emerald-500" />
            SSH Keys, PEM Files &amp; VPN Profiles
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            AES-256-GCM encrypted server SSH hosts, .pem/.ppk private keys, passphrases, and WireGuard/OpenVPN configs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Cancel" : "Add SSH / VPN Profile"}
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
              placeholder="Profile Name (e.g. Prod Bastion)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <select
              value={profileType}
              onChange={(e) => setProfileType(e.target.value as SshVpnProfileType)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {SSH_VPN_PROFILE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.toUpperCase()}
                </option>
              ))}
            </select>
            <input
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder="Host / IP (e.g. 10.0.1.20)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="Port"
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <select
              value={authType}
              onChange={(e) => setAuthType(e.target.value as SshAuthType)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {SSH_AUTH_TYPES.map((a) => (
                <option key={a} value={a}>
                  Auth: {a.toUpperCase()}
                </option>
              ))}
            </select>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Key Passphrase / Password (optional)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <input
              value={jumpHost}
              onChange={(e) => setJumpHost(e.target.value)}
              placeholder="Jump Host / Bastion (optional)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Private Key (.pem / .ppk / id_ed25519)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline">
                  <Upload className="h-3 w-3" />
                  Upload File
                  <input
                    type="file"
                    accept=".pem,.ppk,.key,.txt"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, "key")}
                  />
                </label>
              </div>
              <textarea
                value={privateKey}
                onChange={(e) => setPrivateKey(e.target.value)}
                rows={4}
                placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-2.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  VPN Config (.conf / .ovpn)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline">
                  <Upload className="h-3 w-3" />
                  Upload File
                  <input
                    type="file"
                    accept=".conf,.ovpn,.txt"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, "vpn")}
                  />
                </label>
              </div>
              <textarea
                value={vpnConfig}
                onChange={(e) => setVpnConfig(e.target.value)}
                rows={4}
                placeholder="[Interface] / client dev tun..."
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-2.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes (encrypted)"
              className="flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Encrypting..." : "Save Profile"}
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
            placeholder="Search SSH/VPN profiles by name or host..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as SshVpnProfileType | "all")}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Types</option>
          {SSH_VPN_PROFILE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          {loading ? (
            <p className="text-xs text-[var(--text-muted)]">Loading profiles...</p>
          ) : profiles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
              No SSH or VPN profiles stored yet.
            </div>
          ) : (
            profiles.map((p) => (
              <div
                key={p.id}
                onClick={() => selectProfile(p.id)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 transition ${
                  selected?.id === p.id
                    ? "border-[var(--accent)] bg-[var(--accent)]/5"
                    : "border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {p.name}
                    </span>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-emerald-400">
                      {p.profileType}
                    </span>
                  </div>
                  <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                    {p.host}:{p.port}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(p.id);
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                    <Lock className="h-4 w-4 text-emerald-500" />
                    {selected.name}
                  </h2>
                  <p className="font-mono text-xs text-[var(--text-muted)]">
                    {selected.username ? `${selected.username}@` : ""}
                    {selected.host}:{selected.port} ({selected.profileType.toUpperCase()})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "ssh-cmd",
                      `ssh ${selected.port !== 22 ? `-p ${selected.port} ` : ""}${selected.username ? `${selected.username}@` : ""}${selected.host}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] hover:border-[var(--accent)]"
                >
                  {copiedId === "ssh-cmd" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Terminal className="h-3.5 w-3.5 text-sky-400" />
                  )}
                  {copiedId === "ssh-cmd" ? "Copied SSH Cmd" : "Copy SSH Command"}
                </button>
              </div>

              {selected.privateKey && (
                <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                  <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2">
                    <span className="font-mono text-xs text-slate-200">
                      Private Key (.pem / .ppk)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRevealKey((r) => !r)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                      >
                        {revealKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        {revealKey ? "Mask" : "Reveal"}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText("pem", selected.privateKey!)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedId === "pem" ? "Copied" : "Copy"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadText(`${selected.name.replace(/\s+/g, "_")}.pem`, selected.privateKey!)
                        }
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download .pem
                      </button>
                    </div>
                  </div>
                  <pre className="max-h-56 overflow-auto p-3 font-mono text-xs text-emerald-300">
                    {revealKey ? selected.privateKey : "•••••••••••••••••••••••••••••••• (Encrypted PEM Key)"}
                  </pre>
                </div>
              )}

              {selected.vpnConfig && (
                <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                  <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2">
                    <span className="font-mono text-xs text-slate-200">
                      VPN Profile Config
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyText("vpn", selected.vpnConfig!)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedId === "vpn" ? "Copied" : "Copy"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadText(
                            `${selected.name.replace(/\s+/g, "_")}.${selected.profileType === "openvpn" ? "ovpn" : "conf"}`,
                            selected.vpnConfig!,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                    </div>
                  </div>
                  <pre className="max-h-48 overflow-auto p-3 font-mono text-xs text-sky-300">
                    {revealKey ? selected.vpnConfig : "•••••••••••••••••••••••••••••••• (Encrypted VPN Config)"}
                  </pre>
                </div>
              )}

              {selected.notes && (
                <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-3 text-xs text-[var(--text-secondary)]">
                  {selected.notes}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-10 text-center text-xs text-[var(--text-muted)]">
              Select an SSH or VPN profile to inspect, copy SSH command, or download keys.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
