import { z } from "zod";

export const ENV_CONFIG_ENTITY_TYPES = ["website", "software", "standalone"] as const;
export type EnvConfigEntityType = (typeof ENV_CONFIG_ENTITY_TYPES)[number];

export const ENV_CONFIG_FORMATS = ["env", "json", "nginx", "yaml", "ini", "other"] as const;
export type EnvConfigFormat = (typeof ENV_CONFIG_FORMATS)[number];

export const ENV_CONFIG_ENVIRONMENTS = ["production", "staging", "development", "local"] as const;
export type EnvConfigEnvironment = (typeof ENV_CONFIG_ENVIRONMENTS)[number];

export const envConfigCreateSchema = z.object({
  entityType: z.enum(ENV_CONFIG_ENTITY_TYPES).default("standalone"),
  entityId: z.string().trim().max(120).nullable().optional(),
  entityName: z.string().trim().max(160).nullable().optional(),
  filename: z.string().trim().min(1, "Filename is required").max(160),
  fileFormat: z.enum(ENV_CONFIG_FORMATS).optional(),
  environment: z.enum(ENV_CONFIG_ENVIRONMENTS).default("production"),
  content: z.string().min(1, "Config content is required"),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export type EnvConfigCreateInput = z.infer<typeof envConfigCreateSchema>;

export interface EnvConfigSummaryDTO {
  id: string;
  entityType: EnvConfigEntityType;
  entityId: string | null;
  entityName: string | null;
  filename: string;
  fileFormat: EnvConfigFormat;
  environment: EnvConfigEnvironment;
  version: number;
  isLatest: boolean;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface EnvConfigVersionDTO {
  id: string;
  version: number;
  isLatest: boolean;
  notes: string | null;
  createdAt: number;
}

export interface EnvConfigDetailDTO extends EnvConfigSummaryDTO {
  content: string;
  versions: EnvConfigVersionDTO[];
}

export function inferConfigFormat(filename: string): EnvConfigFormat {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith(".json") || lower.includes("appsettings")) return "json";
  if (lower.endsWith(".conf") || lower.includes("nginx")) return "nginx";
  if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
  if (lower.endsWith(".ini") || lower.endsWith(".toml")) return "ini";
  if (lower.startsWith(".env") || lower.endsWith(".env") || lower.includes(".env.")) {
    return "env";
  }
  return "other";
}
