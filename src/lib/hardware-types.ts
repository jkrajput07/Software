import { z } from "zod";

export const HARDWARE_TYPES = [
  "server",
  "workstation",
  "laptop",
  "router",
  "switch",
  "nas",
  "other",
] as const;
export type HardwareType = (typeof HARDWARE_TYPES)[number];

export const HARDWARE_STATUSES = ["active", "maintenance", "spare", "retired"] as const;
export type HardwareStatus = (typeof HARDWARE_STATUSES)[number];

export const hardwareCustomFieldSchema = z.object({
  key: z.string().trim().min(1).max(100),
  value: z.string().max(1000),
});

export const hardwareCreateSchema = z.object({
  name: z.string().trim().min(1, "Device name is required").max(160),
  assetTag: z.string().trim().max(80).nullable().optional(),
  assetType: z.enum(HARDWARE_TYPES).default("server"),
  serialNumber: z.string().trim().max(120).nullable().optional(),
  manufacturer: z.string().trim().max(120).nullable().optional(),
  model: z.string().trim().max(120).nullable().optional(),
  ipAddress: z.string().trim().max(80).nullable().optional(),
  location: z.string().trim().max(160).nullable().optional(),
  assignedTo: z.string().trim().max(160).nullable().optional(),
  status: z.enum(HARDWARE_STATUSES).default("active"),
  adminUrl: z.string().trim().max(300).nullable().optional(),
  username: z.string().trim().max(160).nullable().optional(),
  password: z.string().max(1000).nullable().optional(),
  customFields: z.array(hardwareCustomFieldSchema).default([]),
  notes: z.string().trim().max(3000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).default([]),
});

export type HardwareCreateInput = z.infer<typeof hardwareCreateSchema>;

export interface HardwareSummaryDTO {
  id: string;
  name: string;
  assetTag: string | null;
  assetType: HardwareType;
  serialNumber: string | null;
  manufacturer: string | null;
  model: string | null;
  ipAddress: string | null;
  location: string | null;
  assignedTo: string | null;
  status: HardwareStatus;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface HardwareDetailDTO extends HardwareSummaryDTO {
  adminUrl: string | null;
  username: string | null;
  password: string | null;
  customFields: Array<{ key: string; value: string }>;
  notes: string | null;
}
