import { z } from "zod";
import {
  customFieldInputSchema,
  dbConfigSchema,
  githubConfigSchema,
  mailConfigSchema,
  type DbConfig,
  type GithubConfig,
  type GithubVisibility,
  type MailConfig,
  type WebsiteCustomFieldDTO,
  type WebsiteCustomFieldInput,
} from "./website-types";

export const SOFTWARE_HOSTINGS = ["live", "localhost", "company_server"] as const;
export type SoftwareHosting = (typeof SOFTWARE_HOSTINGS)[number];

export const SERVER_HEALTH_STATUSES = [
  "healthy",
  "warning",
  "critical",
  "offline",
] as const;
export type ServerHealthStatus = (typeof SERVER_HEALTH_STATUSES)[number];

export const serverDetailsSchema = z.object({
  ip: z.string().trim().max(255).default(""),
  os: z.string().trim().max(255).default(""),
  specs: z.string().trim().max(500).default(""),
  sshUser: z.string().trim().max(255).default(""),
  sshPort: z.string().trim().max(20).default("22"),
  sshPasswordOrKey: z.string().max(4000).default(""),
  accessNotes: z.string().max(4000).default(""),
});

export const apisConfigSchema = z.object({
  baseUrl: z.string().trim().max(500).default(""),
  endpoints: z.string().max(4000).default(""),
  apiKeys: z.string().max(4000).default(""),
  authNotes: z.string().max(4000).default(""),
});

export const softwareMutationSchema = z.object({
  name: z.string().trim().min(1, "Software name is required").max(160),
  version: z.string().trim().max(80).default(""),
  hosting: z.enum(SOFTWARE_HOSTINGS).default("live"),
  domain: z.string().trim().max(500).default(""),
  techStack: z.string().trim().max(500).default(""),
  serverDetails: serverDetailsSchema.default({}),
  dbConfig: dbConfigSchema.default({}),
  apisConfig: apisConfigSchema.default({}),
  mailConfig: mailConfigSchema.default({}),
  githubConfig: githubConfigSchema.default({}),
  buildCommand: z.string().max(4000).default(""),
  serverHealthStatus: z.enum(SERVER_HEALTH_STATUSES).default("healthy"),
  serverHealthNotes: z.string().max(4000).default(""),
  notes: z.string().max(8000).default(""),
  customFields: z.array(customFieldInputSchema).default([]),
});

export type ServerDetails = z.infer<typeof serverDetailsSchema>;
export type ApisConfig = z.infer<typeof apisConfigSchema>;
export type SoftwareMutationInput = z.infer<typeof softwareMutationSchema>;
export type SoftwareCustomFieldInput = WebsiteCustomFieldInput;
export type SoftwareCustomFieldDTO = WebsiteCustomFieldDTO;

export interface SoftwareListItemDTO {
  id: string;
  name: string;
  version: string;
  hosting: SoftwareHosting;
  domain: string;
  techStack: string;
  serverIp: string;
  serverOs: string;
  serverSpecs: string;
  serverHealthStatus: ServerHealthStatus;
  serverHealthNotes: string;
  buildCommand: string;
  githubVisibility: GithubVisibility;
  githubRepo: string;
  githubBranch: string;
  customFieldCount: number;
  hasEncryptedSecrets: boolean;
  updatedAt: number;
  createdAt: number;
}

export interface SoftwareDetailDTO extends SoftwareListItemDTO {
  serverDetails: ServerDetails;
  dbConfig: DbConfig;
  apisConfig: ApisConfig;
  mailConfig: MailConfig;
  githubConfig: GithubConfig;
  notes: string;
  customFields: SoftwareCustomFieldDTO[];
}

export function emptySoftwareForm(): SoftwareMutationInput {
  return {
    name: "",
    version: "",
    hosting: "company_server",
    domain: "",
    techStack: "",
    serverDetails: {
      ip: "",
      os: "",
      specs: "",
      sshUser: "",
      sshPort: "22",
      sshPasswordOrKey: "",
      accessNotes: "",
    },
    dbConfig: {
      engine: "",
      host: "",
      port: "",
      databaseName: "",
      username: "",
      password: "",
      notes: "",
    },
    apisConfig: {
      baseUrl: "",
      endpoints: "",
      apiKeys: "",
      authNotes: "",
    },
    mailConfig: {
      mode: "none",
      smtpHost: "",
      smtpPort: "",
      smtpEncryption: "STARTTLS",
      smtpUser: "",
      smtpPassword: "",
      graphTenantId: "",
      graphClientId: "",
      graphClientSecret: "",
      senderEmail: "",
      notes: "",
    },
    githubConfig: {
      visibility: "none",
      repo: "",
      branch: "",
      tokenOrSshNotes: "",
    },
    buildCommand: "",
    serverHealthStatus: "healthy",
    serverHealthNotes: "",
    notes: "",
    customFields: [],
  };
}
