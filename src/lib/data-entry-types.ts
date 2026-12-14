import { z } from "zod";

export const DATA_ENTRY_CATEGORIES = [
  "investors_data",
  "products_data",
  "custom",
] as const;
export type DataEntryCategory = (typeof DATA_ENTRY_CATEGORIES)[number];

export const DATA_ENTRY_STATUSES = [
  "completed",
  "in_progress",
  "pending_review",
  "draft",
] as const;
export type DataEntryStatus = (typeof DATA_ENTRY_STATUSES)[number];

export const dataEntryMutationSchema = z.object({
  title: z.string().trim().min(1, "Entry title is required").max(180),
  websiteId: z.string().trim().nullable().optional(),
  websiteName: z.string().trim().max(180).default(""),
  entryCategory: z.enum(DATA_ENTRY_CATEGORIES).default("investors_data"),
  customCategory: z.string().trim().max(100).default(""),
  recordCount: z.coerce.number().int().min(0).max(100_000_000).default(0),
  details: z.string().trim().max(2000).default(""),
  entryDate: z.string().trim().min(1, "Date is required"),
  trackingStatus: z.enum(DATA_ENTRY_STATUSES).default("completed"),
  notes: z.string().max(8000).default(""),
});

export type DataEntryMutationInput = z.infer<typeof dataEntryMutationSchema>;

export interface WebsiteOptionDTO {
  id: string;
  name: string;
  url: string;
}

export interface DataEntryListItemDTO {
  id: string;
  title: string;
  websiteId: string | null;
  websiteName: string;
  websiteUrl: string | null;
  entryCategory: DataEntryCategory;
  customCategory: string;
  categoryLabel: string;
  recordCount: number;
  details: string;
  entryDate: number;
  entryDateIso: string;
  trackingStatus: DataEntryStatus;
  hasEncryptedNotes: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface DataEntryDetailDTO extends DataEntryListItemDTO {
  notes: string;
}

export function getCategoryDisplayLabel(
  entryCategory: DataEntryCategory,
  customCategory: string,
): string {
  if (entryCategory === "investors_data") return "Investors Data";
  if (entryCategory === "products_data") return "Products Data";
  return customCategory.trim() || "Custom Entry";
}

export function emptyDataEntryForm(defaultWebsiteId?: string): DataEntryMutationInput {
  return {
    title: "",
    websiteId: defaultWebsiteId ?? null,
    websiteName: "",
    entryCategory: "investors_data",
    customCategory: "",
    recordCount: 0,
    details: "",
    entryDate: new Date().toISOString().slice(0, 10),
    trackingStatus: "completed",
    notes: "",
  };
}
