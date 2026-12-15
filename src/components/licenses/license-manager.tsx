"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CreditCard,
  Plus,
  Receipt,
  Search,
  Trash2,
} from "lucide-react";
import {
  LICENSE_BILLING_CYCLES,
  type LicenseBillingCycle,
  type LicenseDTO,
} from "@/lib/license-types";

export function LicenseManager() {
  const [items, setItems] = useState<LicenseDTO[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    expiringSoon: 0,
    expired: 0,
    annualSpendCents: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [vendor, setVendor] = useState("");
  const [licenseKey, setLicenseKey] = useState("");
  const [costDollars, setCostDollars] = useState("");
  const [billingCycle, setBillingCycle] = useState<LicenseBillingCycle>("annual");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [renewalDate, setRenewalDate] = useState("");
  const [paymentAccount, setPaymentAccount] = useState("");
  const [vendorSupport, setVendorSupport] = useState("");
  const [notes, setNotes] = useState("");

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/licenses?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.licenses ?? []);
        if (data.summary) setSummary(data.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchList, 150);
    return () => clearTimeout(t);
  }, [fetchList]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("License / subscription name is required.");
      return;
    }
    setSaving(true);
    try {
      const parsedCost = costDollars.trim()
        ? Math.round(Number.parseFloat(costDollars) * 100)
        : null;
      const expiresAt = renewalDate
        ? new Date(`${renewalDate}T12:00:00`).getTime()
        : null;

      const res = await fetch("/api/licenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          vendor: vendor.trim() || null,
          licenseKey: licenseKey.trim() || null,
          costCents: Number.isFinite(parsedCost) ? parsedCost : null,
          billingCycle,
          purchaseDate: purchaseDate || null,
          expiresAt,
          paymentAccount: paymentAccount.trim() || null,
          vendorSupport: vendorSupport.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save license");
        return;
      }
      setShowForm(false);
      setName("");
      setVendor("");
      setLicenseKey("");
      setCostDollars("");
      setPaymentAccount("");
      setVendorSupport("");
      setNotes("");
      await fetchList();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/licenses/${id}`, { method: "DELETE" });
    if (res.ok) await fetchList();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-[var(--text-primary)]">
            <Receipt className="h-5 w-5 text-amber-400" />
            Licenses, Subscriptions &amp; Vendor Billing
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Track paid software, domains, SSLs, and APIs with renewal dates, cost, payment cards/accounts, and vendor support contacts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Cancel" : "Add License / Subscription"}
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
          <p className="text-[11px] text-[var(--text-muted)]">Tracked Subscriptions</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)]">
            {summary.total}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
          <p className="text-[11px] text-[var(--text-muted)]">Est. Annual Spend</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)]">
            ${(summary.annualSpendCents / 100).toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
          <p className="text-[11px] text-[var(--text-muted)]">Renewing ≤30d</p>
          <p className="mt-1 font-mono text-xl font-semibold text-amber-400">
            {summary.expiringSoon}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
          <p className="text-[11px] text-[var(--text-muted)]">Expired</p>
          <p className="mt-1 font-mono text-xl font-semibold text-rose-400">
            {summary.expired}
          </p>
        </div>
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
              placeholder="Name (e.g. Cloudflare Pro / Wildcard SSL)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <input
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="Vendor (e.g. Cloudflare, JetBrains)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={costDollars}
                onChange={(e) => setCostDollars(e.target.value)}
                placeholder="Cost ($)"
                type="number"
                step="0.01"
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as LicenseBillingCycle)}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-2 text-xs text-[var(--text-primary)]"
              >
                {LICENSE_BILLING_CYCLES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <input
              value={paymentAccount}
              onChange={(e) => setPaymentAccount(e.target.value)}
              placeholder="Payment Card / Account (e.g. Corp Visa *4242)"
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                Purchase Date
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                Renewal / Expiry Date
              </label>
              <input
                type="date"
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                Vendor Support Contact
              </label>
              <input
                value={vendorSupport}
                onChange={(e) => setVendorSupport(e.target.value)}
                placeholder="support@vendor.com / portal URL"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                License Key (AES-256)
              </label>
              <input
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                placeholder="XXXX-XXXX-XXXX"
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Billing or renewal notes (encrypted)"
              className="flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save License"}
            </button>
          </div>
        </form>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search licenses, vendors, or tags..."
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
        />
      </div>

      {loading ? (
        <p className="text-xs text-[var(--text-muted)]">Loading licenses...</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-10 text-center text-xs text-[var(--text-muted)]">
          No licenses or subscriptions tracked yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((lic) => (
            <div
              key={lic.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {lic.name}
                  </span>
                  {lic.vendor && (
                    <span className="rounded bg-slate-500/15 px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {lic.vendor}
                    </span>
                  )}
                  {lic.renewalAlert === "expired" && (
                    <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-400">
                      <AlertTriangle className="h-3 w-3" />
                      Expired
                    </span>
                  )}
                  {lic.renewalAlert === "soon" && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                      <AlertTriangle className="h-3 w-3" />
                      Renews in {lic.daysUntilRenewal}d
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                  {lic.costCents !== null && (
                    <span className="font-mono text-[var(--text-primary)]">
                      ${(lic.costCents / 100).toFixed(2)} / {lic.billingCycle}
                    </span>
                  )}
                  {lic.paymentAccount && (
                    <span className="inline-flex items-center gap-1">
                      <CreditCard className="h-3 w-3" />
                      {lic.paymentAccount}
                    </span>
                  )}
                  {lic.expiresAt && (
                    <span>Renewal: {new Date(lic.expiresAt).toLocaleDateString()}</span>
                  )}
                  {lic.vendorSupport && <span>Support: {lic.vendorSupport}</span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(lic.id)}
                className="rounded p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
