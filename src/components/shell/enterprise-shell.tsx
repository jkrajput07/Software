"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { CommandPalette } from "./command-palette";
import { SessionLockGuard } from "./session-lock-guard";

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
  const [remainingSeconds, setRemainingSeconds] = useState(
    initialAutoLockMinutes * 60,
  );

  useEffect(() => {
    setAutoLockMinutes(initialAutoLockMinutes);
  }, [initialAutoLockMinutes]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") setCollapsed(true);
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
    <div className="flex h-screen overflow-hidden bg-[#FAFAFA] dark:bg-[#09090B]">
      <Sidebar
        workspaceName={workspaceName}
        collapsed={collapsed}
        onToggleCollapse={toggleSidebar}
        onLockNow={handleLockNow}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar
          remainingSeconds={remainingSeconds}
          onOpenSearch={() => setPaletteOpen(true)}
          onLockNow={handleLockNow}
        />

        <main className="flex-1 overflow-y-auto px-6 py-6">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onToggleSidebar={toggleSidebar}
        onLockNow={handleLockNow}
      />

      <SessionLockGuard
        autoLockMinutes={autoLockMinutes}
        onRemainingSecondsChange={setRemainingSeconds}
      />
    </div>
  );
}
