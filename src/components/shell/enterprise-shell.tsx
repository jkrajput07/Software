"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import dynamic from "next/dynamic";
import { SessionLockGuard } from "./session-lock-guard";

const CommandPalette = dynamic(() => import("./command-palette").then(m => m.CommandPalette));

interface EnterpriseShellProps {
  workspaceName: string;
  initialAutoLockMinutes: number;
  children: React.ReactNode;
}

const SIDEBAR_STORAGE_KEY = "opsvault_sidebar_collapsed";

export function EnterpriseShell({
  workspaceName,
  initialAutoLockMinutes,
  children,
}: EnterpriseShellProps) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [autoLockMinutes, setAutoLockMinutes] = useState(initialAutoLockMinutes);
  useEffect(() => {
    setAutoLockMinutes(initialAutoLockMinutes);
  }, [initialAutoLockMinutes]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true" || window.innerWidth < 850) setCollapsed(true);
    } catch {
      // ignore
    }
  }, []);

  // Listen for auto-lock timeout updates emitted from Dashboard settings controls
  useEffect(() => {
    function handleSettingsEvent(e: Event) {
      const detail = (e as CustomEvent<{ autoLockMinutes?: number }>).detail;
      if (detail?.autoLockMinutes) {
        setAutoLockMinutes(detail.autoLockMinutes);
      }
    }
    window.addEventListener("opsvault:settings-updated", handleSettingsEvent);
    return () =>
      window.removeEventListener(
        "opsvault:settings-updated",
        handleSettingsEvent,
      );
  }, []);

  const toggleSidebar = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleLockNow = useCallback(async () => {
    try {
      await fetch("/api/auth/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "manual_lock" }),
      });
    } finally {
      router.push("/login?reason=locked");
      router.refresh();
    }
  }, [router]);

  // Global keyboard shortcuts: Ctrl+K (Search), Ctrl+B (Sidebar), Ctrl+Shift+L (Lock)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        void handleLockNow();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar, handleLockNow]);

  return (
    <div className="flex h-dvh overflow-hidden bg-[var(--bg-canvas)]">
      <Sidebar
        workspaceName={workspaceName}
        collapsed={collapsed}
        onToggleCollapse={toggleSidebar}
        onLockNow={handleLockNow}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <SessionHeader
          minutes={autoLockMinutes}
          onOpenSearch={() => setPaletteOpen(true)}
          onLockNow={handleLockNow}
        />

        <main className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      {paletteOpen && <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onToggleSidebar={toggleSidebar}
        onLockNow={handleLockNow}
      />}
    </div>
  );
}

// Keep the one-second countdown local so it does not render the whole navigation.
function SessionHeader({ minutes, onOpenSearch, onLockNow }: {
  minutes: number;
  onOpenSearch: () => void;
  onLockNow: () => void;
}) {
  const [seconds, setSeconds] = useState(minutes * 60);
  return (
    <>
      <Topbar remainingSeconds={seconds} onOpenSearch={onOpenSearch} onLockNow={onLockNow} />
      <SessionLockGuard autoLockMinutes={minutes} onRemainingSecondsChange={setSeconds} />
    </>
  );
}
