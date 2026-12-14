import { z } from "zod";
import type { ExpiryEvaluation } from "./expiry";

export const WEBSITE_STATUSES = ["live", "localhost", "staging"] as const;
export type WebsiteStatus = (typeof WEBSITE_STATUSES)[number];

export const GITHUB_VISIBILITIES = ["public", "private", "none"] as const;
export type GithubVisibility = (typeof GITHUB_VISIBILITIES)[number];

export const MAIL_MODES = ["none", "smtp", "graph_api", "both"] as const;
export type MailMode = (typeof MAIL_MODES)[number];

export const CUSTOM_FIELD_TYPES = [
  "text",
  "secret",
  "url",
  "number",
  "date",
] as const;
export type WebsiteCustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export const adminCredsSchema = z.object({
  url: z.string().trim().max(500).default(""),
  username: z.string().trim().max(255).default(""),
  password: z.string().max(1000).default(""),
  notes: z.string().max(4000).default(""),
});

export const dbConfigSchema = z.object({
  engine: z.string().trim().max(100).default(""),
  host: z.string().trim().max(255).default(""),
  port: z.string().trim().max(20).default(""),
  databaseName: z.string().trim().max(255).default(""),
  username: z.string().trim().max(255).default(""),
  password: z.string().max(1000).default(""),
  notes: z.string().max(4000).default(""),
});

export const cpanelConfigSchema = z.object({
  url: z.string().trim().max(500).default(""),
  host: z.string().trim().max(255).default(""),
  port: z.string().trim().max(20).default(""),
  username: z.string().trim().max(255).default(""),
  password: z.string().max(1000).default(""),
  notes: z.string().max(4000).default(""),
});

export const mailConfigSchema = z.object({
  mode: z.enum(MAIL_MODES).default("none"),
  smtpHost: z.string().trim().max(255).default(""),
  smtpPort: z.string().trim().max(20).default(""),
  smtpEncryption: z.string().trim().max(40).default("STARTTLS"),
  smtpUser: z.string().trim().max(255).default(""),
  smtpPassword: z.string().max(1000).default(""),
  graphTenantId: z.string().trim().max(255).default(""),
  graphClientId: z.string().trim().max(255).default(""),
  graphClientSecret: z.string().max(1000).default(""),
  senderEmail: z.string().trim().max(255).default(""),
  notes: z.string().max(4000).default(""),
});

export const cloudflareConfigSchema = z.object({
  tunnelId: z.string().trim().max(255).default(""),
  tunnelName: z.string().trim().max(255).default(""),
  hostnames: z.string().max(2000).default(""),
  ports: z.string().max(500).default(""),
  tunnelToken: z.string().max(4000).default(""),
  notes: z.string().max(4000).default(""),
});

export const githubConfigSchema = z.object({
  visibility: z.enum(GITHUB_VISIBILITIES).default("none"),
  repo: z.string().trim().max(500).default(""),
  branch: z.string().trim().max(255).default(""),
  tokenOrSshNotes: z.string().max(4000).default(""),
});

export const customFieldInputSchema = z.object({
  id: z.string().optional(),
  fieldName: z.string().trim().min(1, "Field key is required").max(120),
  fieldType: z.enum(CUSTOM_FIELD_TYPES).default("text"),
  isEncrypted: z.boolean().default(false),
  value: z.string().max(8000).default(""),
  sortOrder: z.number().int().min(0).default(0),
});

export const websiteMutationSchema = z.object({
  name: z.string().trim().min(1, "Website name is required").max(160),
  url: z.string().trim().min(1, "Domain URL is required").max(500),
  status: z.enum(WEBSITE_STATUSES).default("live"),
  techStack: z.string().trim().max(500).default(""),
  primaryEmail: z.string().trim().max(255).default(""),
  hostingProvider: z.string().trim().max(255).default(""),
  registrar: z.string().trim().max(255).default(""),
  domainExpiresAt: z.string().trim().nullable().optional(),
  sslExpiresAt: z.string().trim().nullable().optional(),
  adminCreds: adminCredsSchema.default({}),
  dbConfig: dbConfigSchema.default({}),
  cpanelConfig: cpanelConfigSchema.default({}),
  mailConfig: mailConfigSchema.default({}),
  cloudflareConfig: cloudflareConfigSchema.default({}),
  githubConfig: githubConfigSchema.default({}),
  notes: z.string().max(8000).default(""),
  customFields: z.array(customFieldInputSchema).default([]),
});

export type AdminCreds = z.infer<typeof adminCredsSchema>;
export type DbConfig = z.infer<typeof dbConfigSchema>;
export type CpanelConfig = z.infer<typeof cpanelConfigSchema>;
export type MailConfig = z.infer<typeof mailConfigSchema>;
export type CloudflareConfig = z.infer<typeof cloudflareConfigSchema>;
export type GithubConfig = z.infer<typeof githubConfigSchema>;
export type WebsiteCustomFieldInput = z.infer<typeof customFieldInputSchema>;
export type WebsiteMutationInput = z.infer<typeof websiteMutationSchema>;

export interface WebsiteCustomFieldDTO {
  id: string;
  fieldName: string;
  fieldType: WebsiteCustomFieldType;
  isEncrypted: boolean;
  value: string;
  sortOrder: number;
}

export interface WebsiteListItemDTO {
  id: string;
  name: string;
  url: string;
  status: WebsiteStatus;
  techStack: string;
  primaryEmail: string;
  hostingProvider: string;
  registrar: string;
  cloudflareTunnelId: string;
  githubVisibility: GithubVisibility;
  githubRepo: string;
  githubBranch: string;
  domainExpiresAt: number | null;
  sslExpiresAt: number | null;
  domainExpiry: ExpiryEvaluation;
  sslExpiry: ExpiryEvaluation;
  customFieldCount: number;
  hasEncryptedSecrets: boolean;
  updatedAt: number;
  createdAt: number;
}

export interface WebsiteDetailDTO extends WebsiteListItemDTO {
  adminCreds: AdminCreds;
  dbConfig: DbConfig;
  cpanelConfig: CpanelConfig;
  mailConfig: MailConfig;
  cloudflareConfig: CloudflareConfig;
  githubConfig: GithubConfig;
  notes: string;
  customFields: WebsiteCustomFieldDTO[];
}

export function emptyWebsiteForm(): WebsiteMutationInput {
  return {
    name: "",
    url: "",
    status: "live",
    techStack: "",
    primaryEmail: "",
    hostingProvider: "",
    registrar: "",
    domainExpiresAt: "",
    sslExpiresAt: "",
    adminCreds: { url: "", username: "", password: "", notes: "" },
    dbConfig: {
      engine: "",
      host: "",
      port: "",
      databaseName: "",
      username: "",
      password: "",
      notes: "",
    },
    cpanelConfig: {
      url: "",
      host: "",
      port: "",
      username: "",
      password: "",
      notes: "",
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
    cloudflareConfig: {
      tunnelId: "",
      tunnelName: "",
      hostnames: "",
      ports: "",
      tunnelToken: "",
      notes: "",
    },
    githubConfig: {
      visibility: "none",
      repo: "",
      branch: "",
      tokenOrSshNotes: "",
    },
    notes: "",
    customFields: [],
  };
}
