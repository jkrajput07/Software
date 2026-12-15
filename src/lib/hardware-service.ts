import crypto from "node:crypto";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { hardwareAssets, type HardwareAssetRow } from "@/db/schema";
import { decryptField, encryptField } from "./vault-helpers";
import type {
  HardwareCreateInput,
  HardwareDetailDTO,
  HardwareSummaryDTO,
  HardwareType,
} from "./hardware-types";

interface EncryptedHardwarePayload {
  adminUrl?: string | null;
  username?: string | null;
  password?: string | null;
  customFields?: Array<{ key: string; value: string }>;
  notes?: string | null;
}

function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

function toSummary(row: HardwareAssetRow): HardwareSummaryDTO {
  return {
    id: row.id,
    name: row.name,
    assetTag: row.assetTag,
    assetType: row.assetType,
    serialNumber: row.serialNumber,
    manufacturer: row.manufacturer,
    model: row.model,
    ipAddress: row.ipAddress,
    location: row.location,
    assignedTo: row.assignedTo,
    status: row.status,
    tags: parseTags(row.tags),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listHardwareAssets(options: {
  assetType?: HardwareType | "all";
  search?: string;
} = {}): Promise<{ assets: HardwareSummaryDTO[]; total: number }> {
  const db = getDb();
  const conditions = [];

  if (options.assetType && options.assetType !== "all") {
    conditions.push(eq(hardwareAssets.assetType, options.assetType));
  }
  if (options.search && options.search.trim()) {
    const pattern = `%${options.search.trim()}%`;
    conditions.push(
      or(
        ilike(hardwareAssets.name, pattern),
        ilike(hardwareAssets.ipAddress, pattern),
        ilike(hardwareAssets.location, pattern),
        ilike(hardwareAssets.manufacturer, pattern),
        ilike(hardwareAssets.model, pattern),
        ilike(hardwareAssets.assetTag, pattern),
      ),
    );
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(hardwareAssets)
          .where(and(...conditions))
          .orderBy(desc(hardwareAssets.updatedAt))
      : await db
          .select()
          .from(hardwareAssets)
          .orderBy(desc(hardwareAssets.updatedAt));

  return { assets: rows.map(toSummary), total: rows.length };
}

export async function getHardwareAssetById(
  id: string,
  dek: Buffer,
): Promise<HardwareDetailDTO | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(hardwareAssets)
    .where(eq(hardwareAssets.id, id));
  if (!row) return null;

  let payload: EncryptedHardwarePayload = {};
  const decrypted = decryptField(
    row.notesEnc,
    dek,
    "hardware_assets",
    row.id,
    "notesEnc",
  );
  if (decrypted) {
    try {
      payload = JSON.parse(decrypted) as EncryptedHardwarePayload;
    } catch {
      payload = { notes: decrypted };
    }
  }

  return {
    ...toSummary(row),
    adminUrl: payload.adminUrl ?? null,
    username: payload.username ?? null,
    password: payload.password ?? null,
    customFields: Array.isArray(payload.customFields) ? payload.customFields : [],
    notes: payload.notes ?? null,
  };
}

export async function createHardwareAsset(
  input: HardwareCreateInput,
  dek: Buffer,
): Promise<HardwareDetailDTO> {
  const db = getDb();
  const now = Date.now();
  const id = crypto.randomUUID();

  const payloadJson = JSON.stringify({
    adminUrl: input.adminUrl?.trim() || null,
    username: input.username?.trim() || null,
    password: input.password || null,
    customFields: input.customFields ?? [],
    notes: input.notes?.trim() || null,
  });

  await db.insert(hardwareAssets).values({
    id,
    name: input.name,
    assetTag: input.assetTag?.trim() || null,
    assetType: input.assetType,
    serialNumber: input.serialNumber?.trim() || null,
    manufacturer: input.manufacturer?.trim() || null,
    model: input.model?.trim() || null,
    ipAddress: input.ipAddress?.trim() || null,
    location: input.location?.trim() || null,
    assignedTo: input.assignedTo?.trim() || null,
    status: input.status,
    notesEnc: encryptField(payloadJson, dek, "hardware_assets", id, "notesEnc"),
    tags: JSON.stringify(input.tags ?? []),
    createdAt: now,
    updatedAt: now,
  });

  const created = await getHardwareAssetById(id, dek);
  if (!created) throw new Error("Failed to load created hardware asset");
  return created;
}

export async function deleteHardwareAsset(id: string): Promise<boolean> {
  const db = getDb();
  const [existing] = await db
    .select({ id: hardwareAssets.id })
    .from(hardwareAssets)
    .where(eq(hardwareAssets.id, id));
  if (!existing) return false;
  await db.delete(hardwareAssets).where(eq(hardwareAssets.id, id));
  return true;
}
