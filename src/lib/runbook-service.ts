import crypto from "node:crypto";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { runbooks, type RunbookRow } from "@/db/schema";
import { recordAuditEvent } from "./audit";
import type {
  RunbookCategory,
  RunbookCommandBlock,
  RunbookDTO,
  RunbookMutationInput,
  RunbookSeverity,
} from "./runbook-types";

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function toDTO(row: RunbookRow): RunbookDTO {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    severity: row.severity,
    summary: row.summary,
    stepsMarkdown: row.stepsMarkdown,
    commands: parseJsonArray<RunbookCommandBlock>(row.commandsJson),
    tags: parseJsonArray<string>(row.tags),
    websiteId: row.websiteId,
    softwareId: row.softwareId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface ListRunbooksOptions {
  category?: RunbookCategory | "all";
  severity?: RunbookSeverity | "all";
  search?: string;
}

export async function listRunbooks(
  options: ListRunbooksOptions = {},
): Promise<{ runbooks: RunbookDTO[]; total: number }> {
  const db = getDb();
  const conditions = [];

  if (options.category && options.category !== "all") {
    conditions.push(eq(runbooks.category, options.category));
  }
  if (options.severity && options.severity !== "all") {
    conditions.push(eq(runbooks.severity, options.severity));
  }
  if (options.search && options.search.trim()) {
    const pattern = `%${options.search.trim()}%`;
    conditions.push(
      or(
        ilike(runbooks.title, pattern),
        ilike(runbooks.summary, pattern),
        ilike(runbooks.stepsMarkdown, pattern),
        ilike(runbooks.commandsJson, pattern),
        ilike(runbooks.tags, pattern),
      ),
    );
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(runbooks)
          .where(and(...conditions))
          .orderBy(desc(runbooks.updatedAt))
      : await db.select().from(runbooks).orderBy(desc(runbooks.updatedAt));

  return {
    runbooks: rows.map(toDTO),
    total: rows.length,
  };
}

export async function getRunbookById(id: string): Promise<RunbookDTO | null> {
  const db = getDb();
  const [row] = await db.select().from(runbooks).where(eq(runbooks.id, id));
  return row ? toDTO(row) : null;
}

export async function createRunbook(
  input: RunbookMutationInput,
): Promise<RunbookDTO> {
  const db = getDb();
  const now = Date.now();
  const id = crypto.randomUUID();

  await db.insert(runbooks).values({
    id,
    title: input.title,
    category: input.category,
    severity: input.severity,
    summary: input.summary?.trim() || null,
    stepsMarkdown: input.stepsMarkdown ?? "",
    commandsJson: JSON.stringify(input.commands ?? []),
    tags: JSON.stringify(input.tags ?? []),
    websiteId: input.websiteId?.trim() || null,
    softwareId: input.softwareId?.trim() || null,
    createdAt: now,
    updatedAt: now,
  });

  await recordAuditEvent("RUNBOOK_CREATED", { title: input.title });
  const created = await getRunbookById(id);
  if (!created) throw new Error("Failed to load created runbook");
  return created;
}

export async function updateRunbook(
  id: string,
  input: RunbookMutationInput,
): Promise<RunbookDTO | null> {
  const db = getDb();
  const [existing] = await db.select().from(runbooks).where(eq(runbooks.id, id));
  if (!existing) return null;

  await db
    .update(runbooks)
    .set({
      title: input.title,
      category: input.category,
      severity: input.severity,
      summary: input.summary?.trim() || null,
      stepsMarkdown: input.stepsMarkdown ?? "",
      commandsJson: JSON.stringify(input.commands ?? []),
      tags: JSON.stringify(input.tags ?? []),
      websiteId: input.websiteId?.trim() || null,
      softwareId: input.softwareId?.trim() || null,
      updatedAt: Date.now(),
    })
    .where(eq(runbooks.id, id));

  await recordAuditEvent("RUNBOOK_UPDATED", { title: input.title });
  return getRunbookById(id);
}

export async function deleteRunbook(id: string): Promise<boolean> {
  const db = getDb();
  const [existing] = await db.select().from(runbooks).where(eq(runbooks.id, id));
  if (!existing) return false;

  await db.delete(runbooks).where(eq(runbooks.id, id));
  await recordAuditEvent("RUNBOOK_DELETED", { title: existing.title });
  return true;
}
