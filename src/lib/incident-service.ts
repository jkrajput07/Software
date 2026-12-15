import crypto from "node:crypto";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { incidentLogs, type IncidentLogRow } from "@/db/schema";
import { recordAuditEvent } from "./audit";
import type {
  IncidentCategory,
  IncidentCreateInput,
  IncidentEntityType,
  IncidentLogDTO,
  IncidentSeverity,
  IncidentStatus,
  IncidentUpdateInput,
} from "./incident-types";

function toDTO(row: IncidentLogRow): IncidentLogDTO {
  return {
    id: row.id,
    entityType: row.entityType,
    entityId: row.entityId,
    entityName: row.entityName,
    title: row.title,
    category: row.category,
    severity: row.severity,
    status: row.status,
    occurredAt: row.occurredAt,
    resolvedAt: row.resolvedAt,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface ListIncidentsOptions {
  entityType?: IncidentEntityType | "all";
  entityId?: string;
  category?: IncidentCategory | "all";
  severity?: IncidentSeverity | "all";
  status?: IncidentStatus | "all";
  search?: string;
}

export async function listIncidents(
  options: ListIncidentsOptions = {},
): Promise<{ incidents: IncidentLogDTO[]; total: number }> {
  const db = getDb();
  const conditions = [];

  if (options.entityType && options.entityType !== "all") {
    conditions.push(eq(incidentLogs.entityType, options.entityType));
  }
  if (options.entityId) {
    conditions.push(eq(incidentLogs.entityId, options.entityId));
  }
  if (options.category && options.category !== "all") {
    conditions.push(eq(incidentLogs.category, options.category));
  }
  if (options.severity && options.severity !== "all") {
    conditions.push(eq(incidentLogs.severity, options.severity));
  }
  if (options.status && options.status !== "all") {
    conditions.push(eq(incidentLogs.status, options.status));
  }
  if (options.search && options.search.trim()) {
    const pattern = `%${options.search.trim()}%`;
    conditions.push(
      or(
        ilike(incidentLogs.title, pattern),
        ilike(incidentLogs.entityName, pattern),
        ilike(incidentLogs.notes, pattern),
      ),
    );
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(incidentLogs)
          .where(and(...conditions))
          .orderBy(desc(incidentLogs.occurredAt), desc(incidentLogs.createdAt))
      : await db
          .select()
          .from(incidentLogs)
          .orderBy(desc(incidentLogs.occurredAt), desc(incidentLogs.createdAt));

  return {
    incidents: rows.map(toDTO),
    total: rows.length,
  };
}

export async function createIncident(
  input: IncidentCreateInput,
): Promise<IncidentLogDTO> {
  const db = getDb();
  const now = Date.now();
  const id = crypto.randomUUID();
  const occurredAt = input.occurredAt ?? now;
  const resolvedAt =
    input.resolvedAt !== undefined
      ? input.resolvedAt
      : input.status === "resolved"
        ? occurredAt
        : null;

  await db.insert(incidentLogs).values({
    id,
    entityType: input.entityType,
    entityId: input.entityId?.trim() || null,
    entityName: input.entityName?.trim() || null,
    title: input.title,
    category: input.category,
    severity: input.severity,
    status: input.status,
    occurredAt,
    resolvedAt,
    notes: input.notes?.trim() || null,
    createdAt: now,
    updatedAt: now,
  });

  await recordAuditEvent("INCIDENT_CREATED", {
    title: input.title,
    severity: input.severity,
    category: input.category,
  });

  const [row] = await db
    .select()
    .from(incidentLogs)
    .where(eq(incidentLogs.id, id));
  return toDTO(row);
}

export async function updateIncident(
  id: string,
  input: IncidentUpdateInput,
): Promise<IncidentLogDTO | null> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(incidentLogs)
    .where(eq(incidentLogs.id, id));
  if (!existing) return null;

  const now = Date.now();
  const nextStatus = input.status ?? existing.status;
  const resolvedAt =
    input.resolvedAt !== undefined
      ? input.resolvedAt
      : nextStatus === "resolved" && !existing.resolvedAt
        ? now
        : existing.resolvedAt;

  await db
    .update(incidentLogs)
    .set({
      title: input.title ?? existing.title,
      category: input.category ?? existing.category,
      severity: input.severity ?? existing.severity,
      status: nextStatus,
      occurredAt: input.occurredAt ?? existing.occurredAt,
      resolvedAt,
      notes: input.notes !== undefined ? input.notes : existing.notes,
      updatedAt: now,
    })
    .where(eq(incidentLogs.id, id));

  const [updated] = await db
    .select()
    .from(incidentLogs)
    .where(eq(incidentLogs.id, id));
  return updated ? toDTO(updated) : null;
}

export async function deleteIncident(id: string): Promise<boolean> {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(incidentLogs)
    .where(eq(incidentLogs.id, id));
  if (!existing) return false;

  await db.delete(incidentLogs).where(eq(incidentLogs.id, id));
  await recordAuditEvent("INCIDENT_DELETED", { title: existing.title });
  return true;
}
