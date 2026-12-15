import { z } from "zod";

export const DEPENDENCY_SOURCE_TYPES = ["website", "software", "hardware"] as const;
export type DependencySourceType = (typeof DEPENDENCY_SOURCE_TYPES)[number];

export const DEPENDENCY_TARGET_TYPES = [
  "website",
  "software",
  "hardware",
  "external",
] as const;
export type DependencyTargetType = (typeof DEPENDENCY_TARGET_TYPES)[number];

export const DEPENDENCY_TYPES = [
  "hosts",
  "calls_api",
  "database",
  "dns",
  "auth",
  "storage",
  "other",
] as const;
export type DependencyType = (typeof DEPENDENCY_TYPES)[number];

export const DEPENDENCY_CRITICALITIES = ["low", "medium", "high", "critical"] as const;
export type DependencyCriticality = (typeof DEPENDENCY_CRITICALITIES)[number];

export const DEPENDENCY_TYPE_LABELS: Record<DependencyType, string> = {
  hosts: "Server / Host",
  database: "Database",
  dns: "Cloudflare Tunnel / DNS",
  calls_api: "SMTP / Graph / API",
  auth: "Auth / SSO",
  storage: "Object Storage",
  other: "Shared Resource",
};

export const dependencyCreateSchema = z.object({
  sourceType: z.enum(DEPENDENCY_SOURCE_TYPES),
  sourceId: z.string().trim().min(1, "Source asset is required").max(160),
  targetType: z.enum(DEPENDENCY_TARGET_TYPES).default("external"),
  targetId: z.string().trim().min(1, "Target resource is required").max(160),
  dependencyType: z.enum(DEPENDENCY_TYPES).default("hosts"),
  criticality: z.enum(DEPENDENCY_CRITICALITIES).default("high"),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type DependencyCreateInput = z.infer<typeof dependencyCreateSchema>;

export interface DependencyDTO {
  id: string;
  sourceType: DependencySourceType;
  sourceId: string;
  sourceName: string;
  targetType: DependencyTargetType;
  targetId: string;
  targetName: string;
  dependencyType: DependencyType;
  criticality: DependencyCriticality;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ImpactResourceNode {
  targetKey: string;
  targetType: DependencyTargetType;
  targetId: string;
  targetName: string;
  dependencyTypes: DependencyType[];
  highestCriticality: DependencyCriticality;
  impactedCount: number;
  impactedAssets: Array<{
    dependencyId: string;
    sourceType: DependencySourceType;
    sourceId: string;
    sourceName: string;
    dependencyType: DependencyType;
    criticality: DependencyCriticality;
    notes: string | null;
  }>;
}
