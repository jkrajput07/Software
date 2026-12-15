import crypto from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { passwords, software, websites, type PasswordRow } from "@/db/schema";
import { recordAuditEvent } from "./audit";
import { decryptField, encryptField } from "./vault-helpers";
import {
  PASSWORD_CATEGORIES,
  PASSWORD_CATEGORY_LABELS,
  type PasswordCategory,
  type PasswordDetailDTO,
  type PasswordListItemDTO,
  type PasswordMutationInput,
} from "./password-types";

function normalizeCategory(raw: string): PasswordCategory {
  if ((PASSWORD_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as PasswordCategory;
  }
  return "other";
}

// List views need presence indicators only. Keep encrypted payloads in the database.
const listColumns = {
  category: passwords.category,
  id: passwords.id,
  title: passwords.title,
  url: passwords.url,
  favorite: passwords.favorite,
  usernameEnc: sql<string | null>`case when nullif(${passwords.usernameEnc}, '') is not null then '1' end`,
  totpSeedEnc: sql<string | null>`case when nullif(${passwords.totpSeedEnc}, '') is not null then '1' end`,
  notesEnc: sql<string | null>`case when nullif(${passwords.notesEnc}, '') is not null then '1' end`,
  websiteId: passwords.websiteId,
  softwareId: passwords.softwareId,
  lastRotatedAt: passwords.lastRotatedAt,
  createdAt: passwords.createdAt,
  updatedAt: passwords.updatedAt,
};

function toListItemDTO(
  row: Pick<PasswordRow, keyof typeof listColumns>,
  siteMap: Map<string, string>,
  swMap: Map<string, string>,
): PasswordListItemDTO {
  const category = normalizeCategory(row.category);
  return {
    id: row.id,
    title: row.title,
    category,
    categoryLabel: PASSWORD_CATEGORY_LABELS[category],
    url: row.url ?? "",
    favorite: Boolean(row.favorite),
    hasUsername: Boolean(row.usernameEnc),
    hasTotpSeed: Boolean(row.totpSeedEnc),
    hasNotes: Boolean(row.notesEnc),
    websiteId: row.websiteId ?? null,
    websiteName: row.websiteId ? (siteMap.get(row.websiteId) ?? null) : null,
    softwareId: row.softwareId ?? null,
    softwareName: row.softwareId ? (swMap.get(row.softwareId) ?? null) : null,
    lastRotatedAt: row.lastRotatedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface ListPasswordsResult {
  items: PasswordListItemDTO[];
  counts: {
    all: number;
    favorites: number;
    byCategory: Record<PasswordCategory, number>;
  };
  websites: Array<{ id: string; name: string }>;
  softwareList: Array<{ id: string; name: string }>;
}

export async function listPasswords(filters?: {
  category?: PasswordCategory | "all";
  favoritesOnly?: boolean;
  search?: string;
}): Promise<ListPasswordsResult> {
  const db = getDb();

  const [pwRows, siteRows, swRows] = await Promise.all([
    db
      .select(listColumns)
      .from(passwords)
      .orderBy(desc(passwords.favorite), desc(passwords.updatedAt)),
    db
      .select({ id: websites.id, name: websites.name })
      .from(websites)
      .orderBy(websites.name),
    db
      .select({ id: software.id, name: software.name })
      .from(software)
      .orderBy(software.name),
  ]);

  const siteMap = new Map<string, string>();
  for (const s of siteRows) siteMap.set(s.id, s.name);
  const swMap = new Map<string, string>();
  for (const s of swRows) swMap.set(s.id, s.name);

  const allMapped = pwRows.map((row) => toListItemDTO(row, siteMap, swMap));

  const byCategory: Record<PasswordCategory, number> = {
    login: 0,
    api_key: 0,
    ssh_key: 0,
    database: 0,
    server: 0,
    certificate: 0,
    other: 0,
  };
  for (const item of allMapped) {
    byCategory[item.category] += 1;
  }

  let filtered = allMapped;
  if (filters?.category && filters.category !== "all") {
    filtered = filtered.filter((p) => p.category === filters.category);
  }
  if (filters?.favoritesOnly) {
    filtered = filtered.filter((p) => p.favorite);
  }

  const q = filters?.search?.trim().toLowerCase();
  if (q) {
    filtered = filtered.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.url.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q) ||
        (p.websiteName ?? "").toLowerCase().includes(q) ||
        (p.softwareName ?? "").toLowerCase().includes(q),
    );
  }

  return {
    items: filtered,
    counts: {
      all: allMapped.length,
      favorites: allMapped.filter((p) => p.favorite).length,
      byCategory,
    },
    websites: siteRows,
    softwareList: swRows,
  };
}

export async function getPasswordById(
  id: string,
  dek: Buffer,
): Promise<PasswordDetailDTO | null> {
  const db = getDb();
  const [rows, siteRows, swRows] = await Promise.all([
    db.select().from(passwords).where(eq(passwords.id, id)).limit(1),
    db.select({ id: websites.id, name: websites.name }).from(websites),
    db.select({ id: software.id, name: software.name }).from(software),
  ]);

  const row = rows[0];
  if (!row) return null;

  const siteMap = new Map(siteRows.map((s) => [s.id, s.name]));
  const swMap = new Map(swRows.map((s) => [s.id, s.name]));

  const username =
    decryptField(row.usernameEnc, dek, "passwords", row.id, "usernameEnc") ?? "";
  const secret =
    decryptField(row.secretEnc, dek, "passwords", row.id, "secretEnc") ?? "";
  const totpSeed =
    decryptField(row.totpSeedEnc, dek, "passwords", row.id, "totpSeedEnc") ?? "";
  const notes =
    decryptField(row.notesEnc, dek, "passwords", row.id, "notesEnc") ?? "";

  return {
    ...toListItemDTO(row, siteMap, swMap),
    username,
    secret,
    totpSeed,
    notes,
  };
}

export async function createPassword(
  input: PasswordMutationInput,
  dek: Buffer,
): Promise<PasswordDetailDTO> {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = Date.now();

  const usernameEnc = encryptField(
    input.username.trim() || null,
    dek,
    "passwords",
    id,
    "usernameEnc",
  );
  const secretEnc = encryptField(
    input.secret,
    dek,
    "passwords",
    id,
    "secretEnc",
  );
  if (!secretEnc) {
    throw new Error("Failed to encrypt password secret");
  }
  const totpSeedEnc = encryptField(
    input.totpSeed.trim() || null,
    dek,
    "passwords",
    id,
    "totpSeedEnc",
  );
  const notesEnc = encryptField(
    input.notes.trim() || null,
    dek,
    "passwords",
    id,
    "notesEnc",
  );

  await db.insert(passwords).values({
    id,
    title: input.title.trim(),
    category: input.category,
    url: input.url.trim() || null,
    usernameEnc,
    secretEnc,
    totpSeedEnc,
    notesEnc,
    websiteId: input.websiteId?.trim() || null,
    softwareId: input.softwareId?.trim() || null,
    lastRotatedAt: now,
    favorite: input.favorite,
    tags: "[]",
    createdAt: now,
    updatedAt: now,
  });

  await recordAuditEvent("PASSWORD_CREATED", {
    passwordId: id,
    title: input.title.trim(),
    category: input.category,
  });

  const created = await getPasswordById(id, dek);
  if (!created) throw new Error("Failed to reload created password");
  return created;
}

export async function updatePassword(
  id: string,
  input: PasswordMutationInput,
  dek: Buffer,
): Promise<PasswordDetailDTO | null> {
  const db = getDb();
  const existing = await db
    .select()
    .from(passwords)
    .where(eq(passwords.id, id))
    .limit(1);

  if (!existing[0]) return null;

  const now = Date.now();
  const prevSecret = decryptField(
    existing[0].secretEnc,
    dek,
    "passwords",
    id,
    "secretEnc",
  );

  const usernameEnc = encryptField(
    input.username.trim() || null,
    dek,
    "passwords",
    id,
    "usernameEnc",
  );
  const secretEnc = encryptField(
    input.secret,
    dek,
    "passwords",
    id,
    "secretEnc",
  );
  if (!secretEnc) throw new Error("Failed to encrypt password secret");

  const totpSeedEnc = encryptField(
    input.totpSeed.trim() || null,
    dek,
    "passwords",
    id,
    "totpSeedEnc",
  );
  const notesEnc = encryptField(
    input.notes.trim() || null,
    dek,
    "passwords",
    id,
    "notesEnc",
  );

  await db
    .update(passwords)
    .set({
      title: input.title.trim(),
      category: input.category,
      url: input.url.trim() || null,
      usernameEnc,
      secretEnc,
      totpSeedEnc,
      notesEnc,
      websiteId: input.websiteId?.trim() || null,
      softwareId: input.softwareId?.trim() || null,
      lastRotatedAt:
        prevSecret !== input.secret ? now : existing[0].lastRotatedAt,
      favorite: input.favorite,
      updatedAt: now,
    })
    .where(eq(passwords.id, id));

  await recordAuditEvent("PASSWORD_UPDATED", {
    passwordId: id,
    title: input.title.trim(),
    rotated: prevSecret !== input.secret,
  });

  return getPasswordById(id, dek);
}

export async function togglePasswordFavorite(
  id: string,
): Promise<{ id: string; favorite: boolean } | null> {
  const db = getDb();
  const existing = await db
    .select({ id: passwords.id, favorite: passwords.favorite })
    .from(passwords)
    .where(eq(passwords.id, id))
    .limit(1);

  if (!existing[0]) return null;

  const next = !existing[0].favorite;
  await db
    .update(passwords)
    .set({ favorite: next, updatedAt: Date.now() })
    .where(eq(passwords.id, id));

  return { id, favorite: next };
}

export async function deletePassword(id: string): Promise<boolean> {
  const db = getDb();
  const existing = await db
    .select({ id: passwords.id, title: passwords.title })
    .from(passwords)
    .where(eq(passwords.id, id))
    .limit(1);

  if (!existing[0]) return false;

  await db.delete(passwords).where(eq(passwords.id, id));
  await recordAuditEvent("PASSWORD_DELETED", {
    passwordId: id,
    title: existing[0].title,
  });
  return true;
}
