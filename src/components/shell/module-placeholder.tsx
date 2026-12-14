import React from "react";
import Link from "next/link";
import { ArrowLeft, Database, Lock, ShieldCheck } from "lucide-react";

interface ModulePlaceholderProps {
  title: string;
  description: string;
  tableName: string;
  encryptedFields: string[];
  recordCount: number;
}

export function ModulePlaceholder({
  title,
  description,
  tableName,
  encryptedFields,
  recordCount,
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {title}
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {description}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Schema Ready • {recordCount} Records
        </div>
      </div>

      {/* Empty Enterprise Shell Panel */}
      <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-white/15 dark:bg-[#111113]">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/10 dark:bg-[#09090B] dark:text-zinc-300">
          <Database className="h-5 w-5" />
        </div>
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          {title} Module Initialized for Phase 2
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          The SQLite table <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-white/10 dark:text-zinc-200">{tableName}</code>, polymorphic <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-white/10 dark:text-zinc-200">custom_fields</code> relation, and AES-256-GCM field encryption helpers are provisioned and verified. Interactive CRUD views arrive in Phase 2.
        </p>

        <div className="mx-auto mt-6 max-w-lg rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left dark:border-white/10 dark:bg-[#09090B]">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <Lock className="h-3 w-3 text-indigo-500" />
            AES-256-GCM Encrypted Columns at Rest
          </div>
          <div className="flex flex-wrap gap-1.5">
            {encryptedFields.map((field) => (
              <span
                key={field}
                className="rounded-md border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] text-indigo-600 dark:text-indigo-300"
              >
                {field}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
