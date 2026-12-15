"use client";

import React, { useState } from "react";
import { Check, Copy, Download, Eye, EyeOff, FileCode2 } from "lucide-react";
import type { EnvConfigFormat } from "@/lib/env-config-types";
import { cn } from "@/lib/utils";

interface ConfigCodeViewerProps {
  filename: string;
  format: EnvConfigFormat;
  content: string;
  defaultRevealed?: boolean;
  className?: string;
}

function renderHighlightedLine(line: string, format: EnvConfigFormat): React.ReactNode {
  const trimmed = line.trim();
  if (!trimmed) return "\u00A0";

  if (trimmed.startsWith("#") || trimmed.startsWith("//") || trimmed.startsWith(";")) {
    return <span className="text-slate-500 italic">{line}</span>;
  }

  if (format === "env" || format === "ini") {
    const eqIdx = line.indexOf("=");
    if (eqIdx > 0) {
      const key = line.slice(0, eqIdx);
      const val = line.slice(eqIdx + 1);
      return (
        <>
          <span className="text-sky-700">{key}</span>
          <span className="text-slate-500">=</span>
          <span className="text-emerald-700">{val}</span>
        </>
      );
    }
  }

  if (format === "json") {
    const match = line.match(/^(\s*)"([^"]+)"(\s*:\s*)(.*)$/);
    if (match) {
      return (
        <>
          <span>{match[1]}</span>
          <span className="text-sky-700">&quot;{match[2]}&quot;</span>
          <span className="text-slate-500">{match[3]}</span>
          <span className="text-amber-700">{match[4]}</span>
        </>
      );
    }
  }

  if (format === "nginx") {
    const match = line.match(/^(\s*)([a-zA-Z_]+)(\s+)(.*)$/);
    if (match) {
      return (
        <>
          <span>{match[1]}</span>
          <span className="text-violet-700">{match[2]}</span>
          <span>{match[3]}</span>
          <span className="text-emerald-700">{match[4]}</span>
        </>
      );
    }
  }

  if (format === "yaml") {
    const colonIdx = line.indexOf(":");
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx);
      const rest = line.slice(colonIdx + 1);
      return (
        <>
          <span className="text-sky-700">{key}</span>
          <span className="text-slate-500">:</span>
          <span className="text-emerald-700">{rest}</span>
        </>
      );
    }
  }

  return <span className="text-slate-700">{line}</span>;
}

export function ConfigCodeViewer({
  filename,
  format,
  content,
  defaultRevealed = false,
  className,
}: ConfigCodeViewerProps) {
  const [revealed, setRevealed] = useState(defaultRevealed);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownload() {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "config.env";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const lines = content.split(/\r?\n/);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-white text-slate-700",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-700" />
          <span className="truncate font-mono text-xs font-medium text-slate-700">
            {filename}
          </span>
          <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-700">
            {format}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRevealed((r) => !r)}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 hover:text-indigo-800"
          >
            {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {revealed ? "Mask" : "Reveal"}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 hover:text-indigo-800"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 hover:text-indigo-800"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
        </div>
      </div>

      <div className="max-h-80 overflow-auto p-3 font-mono text-xs leading-relaxed">
        {revealed ? (
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="w-8 select-none pr-3 text-right text-[11px] text-slate-600 align-top">
                    {idx + 1}
                  </td>
                  <td className="whitespace-pre-wrap break-all">
                    {renderHighlightedLine(line, format)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-slate-700">
            <p className="text-xs">
              Encrypted AES-256-GCM snapshot ({lines.length} lines). Click{" "}
              <span className="font-semibold text-slate-700">Reveal</span> to inspect or{" "}
              <span className="font-semibold text-slate-700">Copy / Download</span> directly.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
