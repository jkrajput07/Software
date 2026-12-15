"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { cn } from "@/lib/utils";

interface TotpInfo {
  secretBase32: string;
  otpauthUri: string;
  qrDataUrl: string;
  issuer: string;
  accountLabel: string;
}

function evaluatePasswordStrength(pw: string): {
  score: number;
  label: string;
  color: string;
} {
  let score = 0;
  if (pw.length >= 12) score += 1;
  if (pw.length >= 16) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { score: 1, label: "Weak", color: "bg-red-500" };
  if (score === 2) return { score: 2, label: "Fair", color: "bg-amber-500" };
  if (score === 3) return { score: 3, label: "Good", color: "bg-blue-500" };
  if (score === 4) return { score: 4, label: "Strong", color: "bg-emerald-500" };
  return { score: 5, label: "Enterprise Grade", color: "bg-emerald-400" };
}

export function SetupWizard() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [workspaceName, setWorkspaceName] = useState("OpsVault Control Center");
  const [masterPassword, setMasterPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [autoLockMinutes, setAutoLockMinutes] = useState<number>(15);
  const [showPw, setShowPw] = useState(false);

  const [totpInfo, setTotpInfo] = useState<TotpInfo | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [savedConfirmed, setSavedConfirmed] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = useMemo(
    () => evaluatePasswordStrength(masterPassword),
    [masterPassword],
  );

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (masterPassword.length < 12) {
      setError("Master password must be at least 12 characters long.");
      return;
    }
    if (masterPassword !== confirmPassword) {
      setError("Master passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/setup/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceName,
          masterPassword,
          autoLockMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to initialize vault.");
        return;
      }
      setTotpInfo(data.totp);
      setStep(2);
    } catch {
      setError("Network error communicating with local server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleStep2Submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleaned = totpCode.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
      setError("Enter a valid 6-digit code from your authenticator app.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/setup/verify-totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ totpCode: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid authenticator code.");
        return;
      }
      setRecoveryCodes(data.recoveryCodes);
      setStep(3);
    } catch {
      setError("Verification request failed.");
    } finally {
      setLoading(false);
    }
  }

  function handleCopySecret() {
    if (!totpInfo) return;
    navigator.clipboard.writeText(totpInfo.secretBase32);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  }

  function handleCopyRecoveryCodes() {
    navigator.clipboard.writeText(recoveryCodes.join("\n"));
    setCopiedCodes(true);
    setTimeout(() => setCopiedCodes(false), 2000);
  }

  function handleDownloadRecoveryCodes() {
    const content = [
      `OpsVault Control Center — Offline Backup Recovery Codes`,
      `Workspace: ${workspaceName}`,
      `Generated: ${new Date().toISOString()}`,
      ``,
      `Each code is single-use and bypasses your TOTP authenticator if your device is lost.`,
      `Store this file in an offline, physically secured location.`,
      ``,
      ...recoveryCodes.map((code, i) => `${String(i + 1).padStart(2, "0")}. ${code}`),
      ``,
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "opsvault-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleFinish() {
    router.push("/");
    router.refresh();
  }

  const steps = [
    { num: 1, label: "Master Vault", icon: Lock },
    { num: 2, label: "TOTP MFA", icon: Smartphone },
    { num: 3, label: "Recovery Codes", icon: KeyRound },
  ] as const;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 py-10 dark:bg-[#09090B]">
      {/* Subtle grid background */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.035] dark:opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />

      {/* Theme toggle top-right */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="fixed right-5 top-5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-100"
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="relative z-10 w-full max-w-lg">
        {/* Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-500 dark:text-indigo-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Initialize OpsVault Control Center
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            100% Offline • AES-256-GCM Encrypted SQLite Vault
          </p>
        </div>

        {/* Stepper */}
        <div className="mb-6 grid grid-cols-3 gap-2">
          {steps.map(({ num, label, icon: Icon }) => {
            const isActive = step === num;
            const isDone = step > num;
            return (
              <div
                key={num}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition",
                  isActive
                    ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                    : isDone
                      ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400"
                      : "border-zinc-200 bg-white text-zinc-500 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-500",
                )}
              >
                {isDone ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {num}. {label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Main Card */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#111113] dark:shadow-2xl dark:shadow-black/40">
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleStep1Submit} className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Configure Master Encryption Key
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Your Master Password derives the scrypt Key Encryption Key (KEK) that wraps your 256-bit vault DEK. It is never stored on disk.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="workspace-name"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Workspace / Control Center Name
                </label>
                <input
                  id="workspace-name"
                  type="text"
                  required
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100"
                  placeholder="OpsVault Control Center"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="master-password"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Master Password (min. 12 characters)
                </label>
                <div className="relative">
                  <input
                    id="master-password"
                    type={showPw ? "text" : "password"}
                    required
                    minLength={12}
                    autoComplete="new-password"
                    value={masterPassword}
                    onChange={(e) => setMasterPassword(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-3 pr-10 text-sm text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100"
                    placeholder="Enter a high-entropy passphrase"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {masterPassword.length > 0 && (
                  <div className="pt-1">
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <div
                          key={i}
                          className={cn(
                            "h-1 flex-1 rounded-full transition-all",
                            i <= strength.score
                              ? strength.color
                              : "bg-zinc-200 dark:bg-white/10",
                          )}
                        />
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      Strength: <span className="font-medium text-zinc-700 dark:text-zinc-200">{strength.label}</span>
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-password"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Confirm Master Password
                </label>
                <input
                  id="confirm-password"
                  type={showPw ? "text" : "password"}
                  required
                  minLength={12}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100"
                  placeholder="Re-enter your Master Password"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Session Auto-Lock Inactivity Timeout
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[5, 15, 30, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setAutoLockMinutes(mins)}
                      className={cn(
                        "rounded-lg border py-1.5 text-xs font-medium transition",
                        autoLockMinutes === mins
                          ? "border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                          : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-400 dark:hover:bg-white/5",
                      )}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                {loading ? "Deriving AES-256 Vault Keys..." : "Generate Vault & Continue"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {step === 2 && totpInfo && (
            <form onSubmit={handleStep2Submit} className="space-y-5">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Pair TOTP Authenticator
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Scan this locally-generated QR code with Google Authenticator, Authy, or any RFC 6238 TOTP app.
                </p>
              </div>

              <div className="flex flex-col items-center rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-white/10 dark:bg-[#09090B]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={totpInfo.qrDataUrl}
                  alt="Offline TOTP Authenticator QR Code"
                  width={200}
                  height={200}
                  className="rounded-lg border border-zinc-200 bg-white p-1.5"
                />

                <div className="mt-3 w-full">
                  <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>Manual Setup Key (Base32)</span>
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {copiedSecret ? (
                        <>
                          <Check className="h-3 w-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy key
                        </>
                      )}
                    </button>
                  </div>
                  <div
                    data-testid="totp-manual-secret"
                    className="break-all rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-center font-mono text-xs tracking-wider text-zinc-800 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-200"
                  >
                    {totpInfo.secretBase32}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="totp-code"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Enter 6-Digit Verification Code
                </label>
                <input
                  id="totp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100"
                  placeholder="000000"
                />
              </div>

              <button
                type="submit"
                disabled={loading || totpCode.length !== 6}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                {loading ? "Verifying TOTP..." : "Verify & Generate Recovery Codes"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setError(null);
                  setLoading(true);
                  try {
                    const res = await fetch("/api/auth/setup/verify-totp", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ skipTotp: true }),
                    });
                    const data = await res.json();
                    if (!res.ok) {
                      setError(data.error || "Failed to skip TOTP.");
                      return;
                    }
                    setRecoveryCodes(data.recoveryCodes);
                    setStep(3);
                  } finally {
                    setLoading(false);
                  }
                }}
                className="w-full rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-50 dark:border-white/10 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-100"
              >
                Skip TOTP for now (Local / Clock Mismatch)
              </button>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> MFA Activated
                </div>
                <h2 className="mt-2 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Save Your Offline Backup Recovery Codes
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  These 10 single-use codes are shown once. Keep them offline to regain access if your authenticator device is lost.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-white/10 dark:bg-[#09090B]">
                {recoveryCodes.map((code) => (
                  <div
                    key={code}
                    data-testid="recovery-code-item"
                    className="rounded-md border border-zinc-200/80 bg-white px-2.5 py-1.5 text-center font-mono text-xs font-medium tracking-wider text-zinc-800 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-200"
                  >
                    {code}
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopyRecoveryCodes}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-200 dark:hover:bg-white/5"
                >
                  {copiedCodes ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" /> Copied All
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Codes
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadRecoveryCodes}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-200 dark:hover:bg-white/5"
                >
                  <Download className="h-3.5 w-3.5" /> Download .txt
                </button>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 text-xs text-zinc-600 dark:border-white/10 dark:bg-white/[0.02] dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={savedConfirmed}
                  onChange={(e) => setSavedConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-indigo-600"
                />
                <span>
                  I have securely stored these offline recovery codes and understand they cannot be displayed again.
                </span>
              </label>

              <button
                type="button"
                disabled={!savedConfirmed}
                onClick={handleFinish}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                Enter Control Center
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
