"use client";

import { EagleBrand, workspaceCaption } from "@/components/eagle-brand";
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
  Smartphone,
} from "lucide-react";

interface LoginFormProps {
  workspaceName: string;
  initialPendingMfa: boolean;
}

export function LoginForm({ workspaceName, initialPendingMfa }: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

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
    <div className="relative flex min-h-screen flex-col items-center justify-center auth-canvas px-5 py-16">
      <div className="relative z-10 w-full max-w-[410px]">
        <header className="mb-7">
          <EagleBrand large />
          {workspaceCaption(workspaceName) && (
            <p className="mt-3 break-words text-sm text-zinc-500">{workspaceCaption(workspaceName)}</p>
          )}
        </header>

        {reason === "locked" && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700">
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              Your session is locked. Sign in again to resume work.
            </span>
          </div>
        )}

        <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {stage === "password" ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900">
                  Sign in
                </h2>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-master-password"
                  className="block text-xs font-medium text-zinc-700"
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
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2.5 pl-9 pr-10 text-sm text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !masterPassword}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? "Checking password…" : "Continue"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-900">
                    {mfaMethod === "totp"
                      ? "TOTP Verification"
                      : "Backup Recovery Code"}
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500">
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
                    className="flex items-center gap-1.5 text-xs font-medium text-zinc-700"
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
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    placeholder="000000"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-recovery-code"
                    className="flex items-center gap-1.5 text-xs font-medium text-zinc-700"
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
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-center font-mono text-sm tracking-widest text-zinc-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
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
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? "Unlocking Vault..." : "Unlock Control Center"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStage("password");
                    setMfaCode("");
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-zinc-500 transition hover:text-zinc-900"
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
                  className="font-medium text-indigo-600 transition hover:underline"
                >
                  {mfaMethod === "totp"
                    ? "Use backup recovery code"
                    : "Use authenticator app"}
                </button>
              </div>
            </form>
          )}
        </div>

      </div>
    </div>
  );
}
