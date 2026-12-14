import { z } from "zod";

export const PASSWORD_CATEGORIES = [
  "login",
  "api_key",
  "ssh_key",
  "database",
  "server",
  "certificate",
  "other",
] as const;
export type PasswordCategory = (typeof PASSWORD_CATEGORIES)[number];

export const PASSWORD_CATEGORY_LABELS: Record<PasswordCategory, string> = {
  login: "Login",
  api_key: "API Key",
  ssh_key: "SSH Key",
  database: "Database",
  server: "Server",
  certificate: "Certificate",
  other: "Other",
};

export const passwordMutationSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(180),
  category: z.enum(PASSWORD_CATEGORIES).default("login"),
  url: z.string().trim().max(500).default(""),
  username: z.string().trim().max(320).default(""),
  secret: z.string().min(1, "Password or secret value is required").max(8000),
  totpSeed: z.string().trim().max(500).default(""),
  notes: z.string().max(8000).default(""),
  websiteId: z.string().trim().nullable().optional(),
  softwareId: z.string().trim().nullable().optional(),
  favorite: z.boolean().default(false),
});

export type PasswordMutationInput = z.infer<typeof passwordMutationSchema>;

export interface PasswordListItemDTO {
  id: string;
  title: string;
  category: PasswordCategory;
  categoryLabel: string;
  url: string;
  favorite: boolean;
  hasUsername: boolean;
  hasTotpSeed: boolean;
  hasNotes: boolean;
  websiteId: string | null;
  websiteName: string | null;
  softwareId: string | null;
  softwareName: string | null;
  lastRotatedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface PasswordDetailDTO extends PasswordListItemDTO {
  username: string;
  secret: string;
  totpSeed: string;
  notes: string;
}

export function emptyPasswordForm(): PasswordMutationInput {
  return {
    title: "",
    category: "login",
    url: "",
    username: "",
    secret: "",
    totpSeed: "",
    notes: "",
    websiteId: null,
    softwareId: null,
    favorite: false,
  };
}
