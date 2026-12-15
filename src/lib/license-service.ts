import crypto from "node:crypto";
import { desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { licenses, type LicenseRow } from "@/db/schema";
import { decryptField, encryptField } from "./vault-helpers";
import type { LicenseCreateInput, LicenseDTO } from "./license-types";

interface EncryptedBillingMeta {
  purchaseDate?: string | null;
  paymentAccount?: string | null;
  vendorSupport?: string | null;
  notes?: string | null;
}

function parseMeta(raw: string | null): EncryptedBillingMeta {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as EncryptedBillingMeta;
  } catch {
    return { notes: raw };
  }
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

function toDTO(row: LicenseRow, dek: Buffer, now = Date.now()): LicenseDTO {
  const meta = parseMeta(
    decryptField(row.notesEnc, dek, "licenses", row.id, "notesEnc"),
  );
  const licenseKey = decryptField(
    row.licenseKeyEnc,
    dek,
    "licenses",
    row.id,
    "licenseKeyEnc",
  );

  let daysUntilRenewal: number | null = null;
  let renewalAlert: "ok" | "soon" | "expired" = "ok";
  if (row.expiresAt) {
    daysUntilRenewal = Math.ceil((row.expiresAt - now) / (1000 * 60 * 60 * 24));
    if (daysUntilRenewal < 0) renewalAlert = "expired";
    else if (daysUntilRenewal <= 30) renewalAlert = "soon";
  }

  return {
    id: row.id,
    name: row.name,
    vendor: row.vendor,
    licenseKey,
    seatsTotal: row.seatsTotal,
    seatsUsed: row.seatsUsed,
    costCents: row.costCents,
    billingCycle: row.billingCycle,
    purchaseDate: meta.purchaseDate ?? null,
    expiresAt: row.expiresAt,
    status: row.status,
    paymentAccount: meta.paymentAccount ?? null,
    vendorSupport: meta.vendorSupport ?? null,
    notes: meta.notes ?? null,
    daysUntilRenewal,
    renewalAlert,
    tags: parseTags(row.tags),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listLicenses(
  dek: Buffer,
  options: { search?: string } = {},
): Promise<{
  licenses: LicenseDTO[];
  summary: { total: number; expiringSoon: number; expired: number; annualSpendCents: number };
}> {
  const db = getDb();
  const rows = options.search?.trim()
    ? await db
        .select()
        .from(licenses)
        .where(
          or(
            ilike(licenses.name, `%${options.search.trim()}%`),
            ilike(licenses.vendor, `%${options.search.trim()}%`),
            ilike(licenses.tags, `%${options.search.trim()}%`),
          ),
        )
        .orderBy(desc(licenses.updatedAt))
    : await db.select().from(licenses).orderBy(desc(licenses.updatedAt));

  const items = rows.map((r) => toDTO(r, dek));
  const expiringSoon = items.filter((i) => i.renewalAlert === "soon").length;
  const expired = items.filter((i) => i.renewalAlert === "expired").length;
  const annualSpendCents = items.reduce((acc, i) => {
    if (!i.costCents) return acc;
    if (i.billingCycle === "monthly") return acc + i.costCents * 12;
    if (i.billingCycle === "annual") return acc + i.costCents;
    return acc;
  }, 0);

  return {
    licenses: items,
    summary: { total: items.length, expiringSoon, expired, annualSpendCents },
  };
}

export async function createLicense(
  input: LicenseCreateInput,
  dek: Buffer,
): Promise<LicenseDTO> {
  const db = getDb();
  const now = Date.now();
  const id = crypto.randomUUID();

  const metaJson = JSON.stringify({
    purchaseDate: input.purchaseDate?.trim() || null,
    paymentAccount: input.paymentAccount?.trim() || null,
    vendorSupport: input.vendorSupport?.trim() || null,
    notes: input.notes?.trim() || null,
  });

  await db.insert(licenses).values({
    id,
    name: input.name,
    vendor: input.vendor?.trim() || null,
    licenseKeyEnc: encryptField(input.licenseKey, dek, "licenses", id, "licenseKeyEnc"),
    seatsTotal: input.seatsTotal,
    seatsUsed: input.seatsUsed,
    costCents: input.costCents ?? null,
    billingCycle: input.billingCycle,
    expiresAt: input.expiresAt ?? null,
    status: input.status,
    notesEnc: encryptField(metaJson, dek, "licenses", id, "notesEnc"),
    tags: JSON.stringify(input.tags ?? []),
    createdAt: now,
    updatedAt: now,
  });

  const [row] = await db.select().from(licenses).where(eq(licenses.id, id));
  return toDTO(row, dek);
}

export async function deleteLicense(id: string): Promise<boolean> {
  const db = getDb();
  const [existing] = await db
    .select({ id: licenses.id })
    .from(licenses)
    .where(eq(licenses.id, id));
  if (!existing) return false;
  await db.delete(licenses).where(eq(licenses.id, id));
  return true;
}
