import { z } from "zod";

export const INCIDENT_ENTITY_TYPES = ["website", "software", "global"] as const;
export type IncidentEntityType = (typeof INCIDENT_ENTITY_TYPES)[number];

export const INCIDENT_CATEGORIES = [
  "maintenance",
  "ssl_renewal",
  "bug_fix",
  "outage",
  "deployment",
  "security",
  "other",
] as const;
export type IncidentCategory = (typeof INCIDENT_CATEGORIES)[number];

export const INCIDENT_SEVERITIES = [
  "info",
  "low",
  "medium",
  "high",
  "critical",
] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export const INCIDENT_STATUSES = ["open", "investigating", "resolved"] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const incidentCreateSchema = z.object({
  entityType: z.enum(INCIDENT_ENTITY_TYPES).default("global"),
  entityId: z.string().trim().max(120).nullable().optional(),
  entityName: z.string().trim().max(160).nullable().optional(),
  title: z.string().trim().min(1, "Title is required").max(200),
  category: z.enum(INCIDENT_CATEGORIES).default("maintenance"),
  severity: z.enum(INCIDENT_SEVERITIES).default("info"),
  status: z.enum(INCIDENT_STATUSES).default("resolved"),
  occurredAt: z.number().int().optional(),
  resolvedAt: z.number().int().nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
});

export const incidentUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  category: z.enum(INCIDENT_CATEGORIES).optional(),
  severity: z.enum(INCIDENT_SEVERITIES).optional(),
  status: z.enum(INCIDENT_STATUSES).optional(),
  occurredAt: z.number().int().optional(),
  resolvedAt: z.number().int().nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
});

export type IncidentCreateInput = z.infer<typeof incidentCreateSchema>;
export type IncidentUpdateInput = z.infer<typeof incidentUpdateSchema>;

export interface IncidentLogDTO {
  id: string;
  entityType: IncidentEntityType;
  entityId: string | null;
  entityName: string | null;
  title: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  occurredAt: number;
  resolvedAt: number | null;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
}
