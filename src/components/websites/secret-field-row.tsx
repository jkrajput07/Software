"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Eye, EyeOff, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

interface SecretFieldRowProps {
  label: string;
  value: string;
  secret?: boolean;
  forceReveal?: boolean;
  multiline?: boolean;
  emptyPlaceholder?: string;
  mono?: boolean;
}

export function SecretFieldRow({
  label,
  value,
  secret = false,
  forceReveal = false,
  multiline = false,
  emptyPlaceholder = "—",
  mono = true,
}: SecretFieldRowProps) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setRevealed(forceReveal);
  }, [forceReveal]);

  const hasValue = value.trim().length > 0;
  const showPlain = !secret || revealed;

  async function handleCopy() {
    if (!hasValue) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback textarea copy for restricted clipboard contexts
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2.5 dark:border-white/[0.07] dark:bg-[#09090B]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          <span className="truncate">{label}</span>
          {secret && (
            <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-300">
              <Lock className="h-2.5 w-2.5" />
              AES-256
            </span>
          )}
        </span>

        {hasValue && (
          <div className="flex shrink-0 items-center gap-1">
            {secret && (
              <button
                type="button"
                onClick={() => setRevealed((v) => !v)}
                aria-label={revealed ? `Hide ${label}` : `Reveal ${label}`}
                title={revealed ? "Hide secret" : "Reveal secret"}
                className="inline-flex h-6 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                {revealed ? (
                  <>
                    <EyeOff className="h-3 w-3" />
                    Hide
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" />
                    Reveal
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label={`Copy ${label}`}
              title="One-click copy to clipboard"
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition",
                copied
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:border-white/10 dark:bg-[#111113] dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-white",
              )}
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {!hasValue ? (
        <span className="text-xs text-zinc-400 dark:text-zinc-600">
          {emptyPlaceholder}
        </span>
      ) : multiline ? (
        <pre
          className={cn(
            "max-h-40 overflow-auto whitespace-pre-wrap break-all text-xs text-zinc-900 dark:text-zinc-100",
            mono && "font-mono",
            !showPlain && "select-none tracking-widest text-zinc-400",
          )}
        >
          {showPlain ? value : "••••••••••••••••••••••••"}
        </pre>
      ) : (
        <div
          className={cn(
            "break-all text-xs text-zinc-900 dark:text-zinc-100",
            mono && "font-mono",
            !showPlain && "select-none tracking-[0.25em] text-zinc-400",
          )}
        >
          {showPlain ? value : "••••••••••••"}
        </div>
      )}
    </div>
  );
}
