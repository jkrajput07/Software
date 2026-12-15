import crypto from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { dataEntries, websites, type DataEntryRow } from "@/db/schema";
import { recordAuditEvent } from "./audit";
import { formatIsoDateInput, parseDateInputToEpochMs } from "./expiry";
import { decryptField, encryptField } from "./vault-helpers";
import {
  getCategoryDisplayLabel,
  type DataEntryCategory,
  type DataEntryDetailDTO,
  type DataEntryListItemDTO,
  type DataEntryMutationInput,
  type DataEntryStatus,
  type WebsiteOptionDTO,
} from "./data-entry-types";

function normalizeCategory(raw: string): DataEntryCategory {
  if (raw === "investors_data" || raw === "products_data" || raw === "custom") {
    return raw;
  }
  return "custom";
}

function normalizeStatus(raw: string): DataEntryStatus {
  if (
    raw === "completed" ||
    raw === "in_progress" ||
    raw === "pending_review" ||
    raw === "draft"
  ) {
    return raw;
  }
  return "completed";
}

// List views need presence indicators only. Keep encrypted payloads in the database.
const listColumns = {
  websiteId: dataEntries.websiteId,
  entryCategory: dataEntries.entryCategory,
  customCategory: dataEntries.customCategory,
  entryDate: dataEntries.entryDate,
  createdAt: dataEntries.createdAt,
  id: dataEntries.id,
  title: dataEntries.title,
  websiteName: dataEntries.websiteName,
  recordCount: dataEntries.recordCount,
  summary: dataEntries.summary,
  trackingStatus: dataEntries.trackingStatus,
  payloadEnc: sql<string | null>`case when nullif(${dataEntries.payloadEnc}, '') is not null then '1' end`,
  updatedAt: dataEntries.updatedAt,
};

function toListItemDTO(
  row: Pick<DataEntryRow, keyof typeof listColumns>,
  siteMap: Map<string, WebsiteOptionDTO>,
): DataEntryListItemDTO {
  const linked = row.websiteId ? siteMap.get(row.websiteId) : undefined;
  const entryCategory = normalizeCategory(row.entryCategory);
  const customCategory = row.customCategory ?? "";
  const effectiveDate = row.entryDate > 0 ? row.entryDate : row.createdAt;

  return {
    id: row.id,
    title: row.title,
    websiteId: row.websiteId ?? null,
    websiteName: linked?.name ?? row.websiteName ?? "Unassigned Website",
    websiteUrl: linked?.url ?? null,
    entryCategory,
    customCategory,
    categoryLabel: getCategoryDisplayLabel(entryCategory, customCategory),
    recordCount: row.recordCount ?? 0,
    details: row.summary ?? "",
    entryDate: effectiveDate,
    entryDateIso: formatIsoDateInput(effectiveDate),
    trackingStatus: normalizeStatus(row.trackingStatus),
    hasEncryptedNotes: Boolean(row.payloadEnc),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface ListDataEntriesResult {
  items: DataEntryListItemDTO[];
  websites: WebsiteOptionDTO[];
  summary: {
    totalEntries: number;
    totalRecords: number;
    investorsCount: number;
    productsCount: number;
    customCount: number;
  };
}

export async function listDataEntries(filters?: {
  category?: DataEntryCategory | "all";
  status?: DataEntryStatus | "all";
  websiteId?: string;
  search?: string;
}): Promise<ListDataEntriesResult> {
  const db = getDb();

  const [entryRows, siteRows] = await Promise.all([
    db
      .select(listColumns)
      .from(dataEntries)
      .orderBy(desc(dataEntries.entryDate), desc(dataEntries.createdAt)),
    db
      .select({ id: websites.id, name: websites.name, url: websites.url })
      .from(websites)
      .orderBy(websites.name),
  ]);

  const siteMap = new Map<string, WebsiteOptionDTO>();
  for (const s of siteRows) {
    siteMap.set(s.id, s);
  }

  const allMapped = entryRows.map((r) => toListItemDTO(r, siteMap));

  const summary = {
    totalEntries: allMapped.length,
    totalRecords: allMapped.reduce((sum, e) => sum + e.recordCount, 0),
    investorsCount: allMapped.filter((e) => e.entryCategory === "investors_data")
      .length,
    productsCount: allMapped.filter((e) => e.entryCategory === "products_data")
      .length,
    customCount: allMapped.filter((e) => e.entryCategory === "custom").length,
  };

  let filtered = allMapped;

  if (filters?.category && filters.category !== "all") {
    filtered = filtered.filter((e) => e.entryCategory === filters.category);
  }
  if (filters?.status && filters.status !== "all") {
    filtered = filtered.filter((e) => e.trackingStatus === filters.status);
  }
  if (filters?.websiteId && filters.websiteId !== "all") {
    filtered = filtered.filter((e) => e.websiteId === filters.websiteId);
  }

  const q = filters?.search?.trim().toLowerCase();
  if (q) {
    filtered = filtered.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.websiteName.toLowerCase().includes(q) ||
        e.categoryLabel.toLowerCase().includes(q) ||
        e.details.toLowerCase().includes(q),
    );
  }

  return {
    items: filtered,
    websites: siteRows,
    summary,
  };
}

export async function getDataEntryById(
  id: string,
  dek: Buffer,
): Promise<DataEntryDetailDTO | null> {
  const db = getDb();
  const [rows, siteRows] = await Promise.all([
    db.select().from(dataEntries).where(eq(dataEntries.id, id)).limit(1),
    db
      .select({ id: websites.id, name: websites.name, url: websites.url })
      .from(websites),
  ]);

  const row = rows[0];
  if (!row) return null;

  const siteMap = new Map<string, WebsiteOptionDTO>();
  for (const s of siteRows) siteMap.set(s.id, s);

  const notes =
    decryptField(row.payloadEnc, dek, "data_entries", row.id, "payloadEnc") ?? "";

  return {
    ...toListItemDTO(row, siteMap),
    notes,
  };
}

export async function createDataEntry(
  input: DataEntryMutationInput,
  dek: Buffer,
): Promise<DataEntryDetailDTO> {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = Date.now();

  let resolvedWebsiteId: string | null = input.websiteId?.trim() || null;
  let resolvedWebsiteName = input.websiteName.trim();

  if (resolvedWebsiteId) {
    const found = await db
      .select({ id: websites.id, name: websites.name })
      .from(websites)
      .where(eq(websites.id, resolvedWebsiteId))
      .limit(1);
    if (found[0]) {
      resolvedWebsiteName = found[0].name;
    } else {
      resolvedWebsiteId = null;
    }
  }

  const categoryLabel = getCategoryDisplayLabel(
    input.entryCategory,
    input.customCategory,
  );
  const entryDateMs = parseDateInputToEpochMs(input.entryDate) ?? now;
  const payloadEnc = input.notes.trim()
    ? encryptField(input.notes, dek, "data_entries", id, "payloadEnc")
    : null;

  await db.insert(dataEntries).values({
    id,
    title: input.title.trim(),
    entryType: "custom",
    websiteId: resolvedWebsiteId,
    websiteName: resolvedWebsiteName || null,
    entryCategory: input.entryCategory,
    customCategory:
      input.entryCategory === "custom" ? input.customCategory.trim() || null : null,
    recordCount: input.recordCount,
    entryDate: entryDateMs,
    trackingStatus: input.trackingStatus,
    category: categoryLabel,
    status: input.trackingStatus === "draft" ? "draft" : "active",
    summary: input.details.trim() || null,
    payloadEnc,
    isConfidential: true,
    tags: "[]",
    createdAt: now,
    updatedAt: now,
  });

  await recordAuditEvent("DATA_ENTRY_CREATED", {
    entryId: id,
    title: input.title.trim(),
    category: categoryLabel,
    recordCount: input.recordCount,
  });

  const created = await getDataEntryById(id, dek);
  if (!created) throw new Error("Failed to reload created data entry");
  return created;
}

export async function updateDataEntry(
  id: string,
  input: DataEntryMutationInput,
  dek: Buffer,
): Promise<DataEntryDetailDTO | null> {
  const db = getDb();
  const existing = await db
    .select({ id: dataEntries.id })
    .from(dataEntries)
    .where(eq(dataEntries.id, id))
    .limit(1);

  if (!existing[0]) return null;

  const now = Date.now();
  let resolvedWebsiteId: string | null = input.websiteId?.trim() || null;
  let resolvedWebsiteName = input.websiteName.trim();

  if (resolvedWebsiteId) {
    const found = await db
      .select({ id: websites.id, name: websites.name })
      .from(websites)
      .where(eq(websites.id, resolvedWebsiteId))
      .limit(1);
    if (found[0]) {
      resolvedWebsiteName = found[0].name;
    } else {
      resolvedWebsiteId = null;
    }
  }

  const categoryLabel = getCategoryDisplayLabel(
    input.entryCategory,
    input.customCategory,
  );
  const entryDateMs = parseDateInputToEpochMs(input.entryDate) ?? now;
  const payloadEnc = input.notes.trim()
    ? encryptField(input.notes, dek, "data_entries", id, "payloadEnc")
    : null;

  await db
    .update(dataEntries)
    .set({
      title: input.title.trim(),
      websiteId: resolvedWebsiteId,
      websiteName: resolvedWebsiteName || null,
      entryCategory: input.entryCategory,
      customCategory:
        input.entryCategory === "custom" ? input.customCategory.trim() || null : null,
      recordCount: input.recordCount,
      entryDate: entryDateMs,
      trackingStatus: input.trackingStatus,
      category: categoryLabel,
      status: input.trackingStatus === "draft" ? "draft" : "active",
      summary: input.details.trim() || null,
      payloadEnc,
      updatedAt: now,
    })
    .where(eq(dataEntries.id, id));

  await recordAuditEvent("DATA_ENTRY_UPDATED", {
    entryId: id,
    title: input.title.trim(),
    category: categoryLabel,
    recordCount: input.recordCount,
  });

  return getDataEntryById(id, dek);
}

export async function deleteDataEntry(id: string): Promise<boolean> {
  const db = getDb();
  const existing = await db
    .select({ id: dataEntries.id, title: dataEntries.title })
    .from(dataEntries)
    .where(eq(dataEntries.id, id))
    .limit(1);

  if (!existing[0]) return false;

  await db.delete(dataEntries).where(eq(dataEntries.id, id));
  await recordAuditEvent("DATA_ENTRY_DELETED", {
    entryId: id,
    title: existing[0].title,
  });

  return true;
}
