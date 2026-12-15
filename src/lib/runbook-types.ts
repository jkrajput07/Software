import { z } from "zod";

export const RUNBOOK_CATEGORIES = [
  "recovery",
  "deployment",
  "database",
  "networking",
  "security",
  "incident",
  "other",
] as const;
export type RunbookCategory = (typeof RUNBOOK_CATEGORIES)[number];

export const RUNBOOK_SEVERITIES = ["routine", "urgent", "emergency"] as const;
export type RunbookSeverity = (typeof RUNBOOK_SEVERITIES)[number];

export const runbookCommandSchema = z.object({
  label: z.string().trim().min(1).max(160),
  command: z.string().trim().min(1).max(4000),
  description: z.string().trim().max(500).optional().default(""),
});

export type RunbookCommandBlock = z.infer<typeof runbookCommandSchema>;

export const runbookMutationSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  category: z.enum(RUNBOOK_CATEGORIES).default("recovery"),
  severity: z.enum(RUNBOOK_SEVERITIES).default("routine"),
  summary: z.string().trim().max(500).nullable().optional(),
  stepsMarkdown: z.string().max(20000).default(""),
  commands: z.array(runbookCommandSchema).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).default([]),
  websiteId: z.string().trim().nullable().optional(),
  softwareId: z.string().trim().nullable().optional(),
});

export type RunbookMutationInput = z.infer<typeof runbookMutationSchema>;

export interface RunbookDTO {
  id: string;
  title: string;
  category: RunbookCategory;
  severity: RunbookSeverity;
  summary: string | null;
  stepsMarkdown: string;
  commands: RunbookCommandBlock[];
  tags: string[];
  websiteId: string | null;
  softwareId: string | null;
  createdAt: number;
  updatedAt: number;
}
