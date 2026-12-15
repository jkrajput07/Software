"use client";

import React, { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  Shield,
  Smartphone,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";

interface LoginFormProps {
  workspaceName: string;
  initialPendingMfa: boolean;
}

export function LoginForm({ workspaceName, initialPendingMfa }: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, toggleTheme } = useTheme();

  const reason = searchParams.get("reason");

  const [stage, setStage] = useState<"password" | "mfa">(
    initialPendingMfa ? "mfa" : "password",
  );
  const [mfaMethod, setMfaMethod] = useState<"totp" | "recovery">("totp");

  const [masterPassword, setMasterPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ masterPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid Master Password.");
        return;
      }
      setMasterPassword("");
      if (data.requiresMfa === false) {
        router.push("/");
        router.refresh();
        return;
      }
      setMfaCode("");
      setStage("mfa");
    } catch {
      setError("Failed to contact local vault server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: mfaMethod,
          code: mfaCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "MFA verification failed.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Failed to verify MFA token.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 py-10 dark:bg-[#09090B]">
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.035] dark:opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />

      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="fixed right-5 top-5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-100"
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-xs dark:border-white/10 dark:bg-[#111113] dark:text-zinc-100">
            <Shield className="h-5 w-5 text-indigo-500 dark:text-indigo-400" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {workspaceName}
          </h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Vault Locked • AES-256-GCM Encrypted at Rest
          </p>
        </div>

        {reason === "locked" && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              Session automatically locked and vault decryption key purged from memory. Re-authenticate to unlock.
            </span>
          </div>
        )}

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

          {stage === "password" ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Step 1 of 2 — Master Password
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Enter your Master Password to unwrap the local AES-256 Data Encryption Key.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-master-password"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Master Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="login-master-password"
                    type={showPw ? "text" : "password"}
                    required
                    autoFocus
                    autoComplete="current-password"
                    value={masterPassword}
                    onChange={(e) => setMasterPassword(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2.5 pl-9 pr-10 text-sm text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100"
                    placeholder="Enter Master Password"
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
              </div>

              <button
                type="submit"
                disabled={loading || !masterPassword}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                {loading ? "Verifying Key..." : "Continue to MFA"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Step 2 of 2 —{" "}
                    {mfaMethod === "totp"
                      ? "TOTP Verification"
                      : "Backup Recovery Code"}
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {mfaMethod === "totp"
                      ? "Enter the 6-digit code from Google Authenticator or Authy."
                      : "Enter one of your unused single-use offline recovery codes."}
                  </p>
                </div>
              </div>

              {mfaMethod === "totp" ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-totp-code"
                    className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-indigo-500" />
                    6-Digit Authenticator Code
                  </label>
                  <input
                    id="login-totp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    required
                    value={mfaCode}
                    onChange={(e) =>
                      setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100"
                    placeholder="000000"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-recovery-code"
                    className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                    Offline Backup Recovery Code
                  </label>
                  <input
                    id="login-recovery-code"
                    type="text"
                    autoFocus
                    required
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-center font-mono text-sm tracking-widest text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-100"
                    placeholder="XXXX-XXXX-XXXX"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={
                  loading ||
                  (mfaMethod === "totp"
                    ? mfaCode.length !== 6
                    : mfaCode.trim().length < 12)
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                {loading ? "Unlocking Vault..." : "Unlock Control Center"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 text-xs dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setStage("password");
                    setMfaCode("");
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-zinc-500 transition hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMfaMethod((m) => (m === "totp" ? "recovery" : "totp"));
                    setMfaCode("");
                    setError(null);
                  }}
                  className="font-medium text-indigo-600 transition hover:underline dark:text-indigo-400"
                >
                  {mfaMethod === "totp"
                    ? "Use backup recovery code"
                    : "Use authenticator app"}
                </button>
              </div>
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
          Local-only execution • Zero external telemetry • SQLite WAL
        </p>
      </div>
    </div>
  );
}
