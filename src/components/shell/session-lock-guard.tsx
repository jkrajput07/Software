"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Lock } from "lucide-react";
import { formatCountdown } from "@/lib/utils";

interface SessionLockGuardProps {
  autoLockMinutes: number;
  onRemainingSecondsChange: (seconds: number) => void;
}

const SESSION_EXPIRES_AT_KEY = "opsvault_session_expires_at";
const SESSION_DURATION_MS_KEY = "opsvault_session_duration_ms";
const SESSION_LOCKED_KEY = "opsvault_session_locked_at";

function readNumberStorage(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeNumberStorage(key: string, value: number): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // ignore storage errors
  }
}

export function SessionLockGuard({
  autoLockMinutes,
  onRemainingSecondsChange,
}: SessionLockGuardProps) {
  const router = useRouter();
  const timeoutMs = autoLockMinutes * 60 * 1000;

  const expiresAtRef = useRef<number>(Date.now() + timeoutMs);
  const lastHeartbeatRef = useRef<number>(Date.now());
  const lockingRef = useRef<boolean>(false);

  const [warningSeconds, setWarningSeconds] = useState<number | null>(null);

  const triggerAutoLock = useCallback(async () => {
    if (lockingRef.current) return;
    const sharedExpiresAt = readNumberStorage(SESSION_EXPIRES_AT_KEY);
    if (sharedExpiresAt && sharedExpiresAt > Date.now()) {
      expiresAtRef.current = sharedExpiresAt;
      setWarningSeconds(null);
      return;
    }
    lockingRef.current = true;
    try {
      window.localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
      window.localStorage.setItem(SESSION_LOCKED_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    try {
      await fetch("/api/auth/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "inactivity_timeout" }),
      });
    } catch {
      // proceed to login redirect regardless
    }
    router.push("/login?reason=locked");
    router.refresh();
  }, [router]);

  const checkServerStatus = useCallback(async () => {
    if (lockingRef.current) return;
    lastHeartbeatRef.current = Date.now();
    try {
      const res = await fetch("/api/auth/status", { method: "GET" });
      if (res.status === 401) {
        lockingRef.current = true;
        try {
          window.localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
        } catch {
          // ignore
        }
        router.push("/login?reason=locked");
        router.refresh();
        return;
      }
      const data = await res.json().catch(() => null);
      if (data && data.authenticated === false) {
        lockingRef.current = true;
        try {
          window.localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
        } catch {
          // ignore
        }
        router.push("/login?reason=locked");
        router.refresh();
      }
    } catch {
      // keep local timer running
    }
  }, [router]);

  const sendHeartbeat = useCallback(async () => {
    if (lockingRef.current) return;
    lastHeartbeatRef.current = Date.now();
    try {
      const res = await fetch("/api/auth/heartbeat", { method: "POST" });
      if (res.status === 401) {
        lockingRef.current = true;
        try {
          window.localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
        } catch {
          // ignore
        }
        router.push("/login?reason=locked");
        router.refresh();
      }
    } catch {
      // keep local timer running
    }
  }, [router]);

  const extendSession = useCallback(() => {
    const now = Date.now();
    const nextExpiresAt = now + timeoutMs;
    expiresAtRef.current = nextExpiresAt;
    writeNumberStorage(SESSION_EXPIRES_AT_KEY, nextExpiresAt);
    writeNumberStorage(SESSION_DURATION_MS_KEY, timeoutMs);
    setWarningSeconds(null);
    onRemainingSecondsChange(Math.ceil(timeoutMs / 1000));
    void sendHeartbeat();
  }, [onRemainingSecondsChange, sendHeartbeat, timeoutMs]);

  useEffect(() => {
    const now = Date.now();
    const storedExpiresAt = readNumberStorage(SESSION_EXPIRES_AT_KEY);
    const storedDurationMs = readNumberStorage(SESSION_DURATION_MS_KEY);

    let effectiveExpiresAt: number;
    if (
      storedExpiresAt &&
      storedExpiresAt > now &&
      storedDurationMs === timeoutMs
    ) {
      effectiveExpiresAt = storedExpiresAt;
    } else {
      effectiveExpiresAt = now + timeoutMs;
      writeNumberStorage(SESSION_EXPIRES_AT_KEY, effectiveExpiresAt);
      writeNumberStorage(SESSION_DURATION_MS_KEY, timeoutMs);
    }

    expiresAtRef.current = effectiveExpiresAt;
    onRemainingSecondsChange(Math.ceil(Math.max(0, effectiveExpiresAt - now) / 1000));
  }, [timeoutMs, onRemainingSecondsChange]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_EXPIRES_AT_KEY && event.newValue) {
        const ts = Number(event.newValue);
        if (Number.isFinite(ts) && ts > 0) {
          expiresAtRef.current = ts;
          const remainingSec = Math.ceil(Math.max(0, ts - Date.now()) / 1000);
          onRemainingSecondsChange(remainingSec);
          if (remainingSec > 60) setWarningSeconds(null);
        }
      } else if (event.key === SESSION_LOCKED_KEY && event.newValue && !lockingRef.current) {
        lockingRef.current = true;
        router.push("/login?reason=locked");
        router.refresh();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        const shared = readNumberStorage(SESSION_EXPIRES_AT_KEY);
        if (shared) expiresAtRef.current = shared;
        const remainingMs = Math.max(0, expiresAtRef.current - Date.now());
        const remainingSec = Math.ceil(remainingMs / 1000);
        onRemainingSecondsChange(remainingSec);
        if (remainingSec <= 0) {
          void triggerAutoLock();
        } else {
          setWarningSeconds(remainingSec <= 60 ? remainingSec : null);
        }
      }
    };

    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibilityChange);

    const tick = window.setInterval(() => {
      const now = Date.now();
      const remainingMs = Math.max(0, expiresAtRef.current - now);
      const remainingSec = Math.ceil(remainingMs / 1000);
      onRemainingSecondsChange(remainingSec);

      if (remainingSec <= 0) {
        void triggerAutoLock();
      } else {
        if (now - lastHeartbeatRef.current >= 60_000) {
          void checkServerStatus();
        }
        if (remainingSec <= 60) {
          setWarningSeconds(remainingSec);
        } else {
          setWarningSeconds(null);
        }
      }
    }, 1000);

    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.clearInterval(tick);
    };
  }, [onRemainingSecondsChange, triggerAutoLock, checkServerStatus, router]);

  if (warningSeconds === null) return null;

  return (
    <div
      role="status"
      className="fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-xl border border-amber-500/40 bg-white px-4 py-3 text-xs shadow-xl dark:bg-[#141417]"
    >
      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
      <div>
        <p className="font-medium text-zinc-900 dark:text-zinc-100">
          Auto-locking vault in {formatCountdown(warningSeconds)}
        </p>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Click below to extend your session before it locks.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          extendSession();
        }}
        className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
      >
        Extend Session
      </button>
      <button
        type="button"
        onClick={() => void triggerAutoLock()}
        aria-label="Lock now"
        className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:text-zinc-900 dark:border-white/10 dark:text-zinc-400 dark:hover:text-white"
      >
        <Lock className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
