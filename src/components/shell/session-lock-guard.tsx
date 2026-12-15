"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Lock } from "lucide-react";
import { formatCountdown } from "@/lib/utils";

interface SessionLockGuardProps {
  autoLockMinutes: number;
  onRemainingSecondsChange: (seconds: number) => void;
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

  const triggerAutoLock = useCallback(async () => {
    if (lockingRef.current) return;
    lockingRef.current = true;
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
    if (now - lastActivityRef.current >= timeoutMs) {
      void triggerAutoLock();
      return;
    }
    lastActivityRef.current = now;
    setWarningSeconds(null);

    if (now - lastHeartbeatRef.current >= 30_000) {
      void sendHeartbeat();
    }
  }, [sendHeartbeat, timeoutMs, triggerAutoLock]);

  useEffect(() => {
    lastActivityRef.current = Date.now();
    onRemainingSecondsChange(Math.ceil(timeoutMs / 1000));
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

    for (const ev of events) {
      window.addEventListener(ev, onUserActivity, { passive: true, capture: true });
    }

    const tick = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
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
      window.clearInterval(tick);
      if (throttleTimer !== null) {
        window.clearTimeout(throttleTimer);
      }
    };
  }, [timeoutMs, recordActivity, onRemainingSecondsChange, triggerAutoLock]);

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
