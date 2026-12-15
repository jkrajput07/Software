"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Lock } from "lucide-react";
import { formatCountdown } from "@/lib/utils";

interface SessionLockGuardProps {
  autoLockMinutes: number;
  onRemainingSecondsChange: (seconds: number) => void;
}

const LAST_ACTIVITY_KEY = "opsvault_last_activity_at";
const SESSION_LOCKED_KEY = "opsvault_session_locked_at";

function readSharedLastActivity(fallback: number): number {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVITY_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function writeSharedLastActivity(ts: number): void {
  try {
    window.localStorage.setItem(LAST_ACTIVITY_KEY, String(ts));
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

  const lastActivityRef = useRef<number>(Date.now());
  const lastHeartbeatRef = useRef<number>(Date.now());
  const lockingRef = useRef<boolean>(false);

  const [warningSeconds, setWarningSeconds] = useState<number | null>(null);

  const syncFromSharedActivity = useCallback((): number => {
    const shared = readSharedLastActivity(lastActivityRef.current);
    if (shared > lastActivityRef.current) {
      lastActivityRef.current = shared;
    }
    return lastActivityRef.current;
  }, []);

  const triggerAutoLock = useCallback(async () => {
    if (lockingRef.current) return;
    // Re-check shared activity across all tabs before locking
    const latestActivity = syncFromSharedActivity();
    if (Date.now() - latestActivity < timeoutMs) {
      setWarningSeconds(null);
      return;
    }
    lockingRef.current = true;
    try {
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
  }, [router, syncFromSharedActivity, timeoutMs]);

  const sendHeartbeat = useCallback(async () => {
    if (lockingRef.current) return;
    lastHeartbeatRef.current = Date.now();
    try {
      const res = await fetch("/api/auth/heartbeat", { method: "POST" });
      if (res.status === 401) {
        lockingRef.current = true;
        router.push("/login?reason=locked");
        router.refresh();
      }
    } catch {
      // keep local timer running
    }
  }, [router]);

  const recordActivity = useCallback(() => {
    const now = Date.now();
    const latestActivity = syncFromSharedActivity();
    if (now - latestActivity >= timeoutMs) {
      void triggerAutoLock();
      return;
    }
    lastActivityRef.current = now;
    writeSharedLastActivity(now);
    setWarningSeconds(null);

    if (now - lastHeartbeatRef.current >= 30_000) {
      void sendHeartbeat();
    }
  }, [sendHeartbeat, syncFromSharedActivity, timeoutMs, triggerAutoLock]);

  useEffect(() => {
    const now = Date.now();
    const shared = readSharedLastActivity(now);
    const effective = now - shared < timeoutMs ? shared : now;
    lastActivityRef.current = effective;
    writeSharedLastActivity(effective);
    const remainingSec = Math.ceil(Math.max(0, timeoutMs - (now - effective)) / 1000);
    onRemainingSecondsChange(remainingSec);
  }, [timeoutMs, onRemainingSecondsChange]);

  useEffect(() => {
    const events: (keyof WindowEventMap)[] = [
      "pointermove",
      "pointerdown",
      "keydown",
      "scroll",
    ];
    let throttleTimer: number | null = null;
    const onUserActivity = () => {
      if (throttleTimer !== null) return;
      recordActivity();
      throttleTimer = window.setTimeout(() => {
        throttleTimer = null;
      }, 1500);
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === LAST_ACTIVITY_KEY && event.newValue) {
        const ts = Number(event.newValue);
        if (Number.isFinite(ts) && ts > lastActivityRef.current) {
          lastActivityRef.current = ts;
          setWarningSeconds(null);
        }
      } else if (event.key === SESSION_LOCKED_KEY && event.newValue && !lockingRef.current) {
        lockingRef.current = true;
        router.push("/login?reason=locked");
        router.refresh();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        const latest = syncFromSharedActivity();
        const remainingMs = Math.max(0, timeoutMs - (Date.now() - latest));
        onRemainingSecondsChange(Math.ceil(remainingMs / 1000));
        if (remainingMs > 0) {
          setWarningSeconds(remainingMs <= 60_000 ? Math.ceil(remainingMs / 1000) : null);
        }
      }
    };

    for (const ev of events) {
      window.addEventListener(ev, onUserActivity, { passive: true, capture: true });
    }
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibilityChange);

    const tick = window.setInterval(() => {
      const latest = syncFromSharedActivity();
      const elapsed = Date.now() - latest;
      const remainingMs = Math.max(0, timeoutMs - elapsed);
      const remainingSec = Math.ceil(remainingMs / 1000);
      onRemainingSecondsChange(remainingSec);

      if (remainingSec <= 0) {
        void triggerAutoLock();
      } else if (remainingSec <= 60) {
        setWarningSeconds(remainingSec);
      } else {
        setWarningSeconds(null);
      }
    }, 1000);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, onUserActivity, true);
      }
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.clearInterval(tick);
      if (throttleTimer !== null) {
        window.clearTimeout(throttleTimer);
      }
    };
  }, [timeoutMs, recordActivity, onRemainingSecondsChange, triggerAutoLock, syncFromSharedActivity, router]);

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
          Move cursor or click below to keep session unlocked.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          recordActivity();
        }}
        className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
      >
        Stay Active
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
