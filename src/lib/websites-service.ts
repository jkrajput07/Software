import crypto from "node:crypto";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { atomic, getDb } from "@/db";
import { customFields, websites, type WebsiteRow } from "@/db/schema";
import { recordAuditEvent } from "./audit";
import {
  evaluateExpiry,
  parseDateInputToEpochMs,
  summarizeWebsiteExpiries,
  type ExpirySummary,
} from "./expiry";
import {
  decryptCustomFieldValue,
  decryptField,
  encryptCustomFieldValue,
  encryptField,
} from "./vault-helpers";
import {
  adminCredsSchema,
  cloudflareConfigSchema,
  cpanelConfigSchema,
  dbConfigSchema,
  githubConfigSchema,
  mailConfigSchema,
  type WebsiteCustomFieldDTO,
  type WebsiteCustomFieldInput,
  type WebsiteCustomFieldType,
  type WebsiteDetailDTO,
  type WebsiteListItemDTO,
  type WebsiteMutationInput,
  type WebsiteStatus,
} from "./website-types";

function mapStatusToEnvironment(
  status: WebsiteStatus,
): "production" | "staging" | "development" | "internal" {
  if (status === "live") return "production";
  if (status === "staging") return "staging";
  return "development";
}

function normalizeStatus(raw: string): WebsiteStatus {
  if (raw === "live" || raw === "localhost" || raw === "staging") {
    return raw;
  }
  return "live";
}

function safeJsonDecrypt<T>(
  envelope: string | null | undefined,
  dek: Buffer,
  websiteId: string,
  fieldName: string,
  parser: { parse: (v: unknown) => T },
): T {
  const plain = decryptField(envelope, dek, "websites", websiteId, fieldName);
  if (!plain) {
    return parser.parse({});
  }
  try {
    return parser.parse(JSON.parse(plain));
  } catch {
    return parser.parse({});
  }
}

// List views need presence indicators only. Keep encrypted payloads in the database.
const listColumns = {
  status: websites.status,
  id: websites.id,
  name: websites.name,
  url: websites.url,
  techStack: websites.techStack,
  primaryEmail: websites.primaryEmail,
  hostingProvider: websites.hostingProvider,
  registrar: websites.registrar,
  cloudflareTunnelId: websites.cloudflareTunnelId,
  githubVisibility: websites.githubVisibility,
  githubRepo: websites.githubRepo,
  githubBranch: websites.githubBranch,
  domainExpiresAt: websites.domainExpiresAt,
  sslExpiresAt: websites.sslExpiresAt,
  adminCredsEnc: sql<string | null>`case when nullif(${websites.adminCredsEnc}, '') is not null then '1' end`,
  dbConfigEnc: sql<string | null>`case when nullif(${websites.dbConfigEnc}, '') is not null then '1' end`,
  cpanelConfigEnc: sql<string | null>`case when nullif(${websites.cpanelConfigEnc}, '') is not null then '1' end`,
  mailConfigEnc: sql<string | null>`case when nullif(${websites.mailConfigEnc}, '') is not null then '1' end`,
  cloudflareConfigEnc: sql<string | null>`case when nullif(${websites.cloudflareConfigEnc}, '') is not null then '1' end`,
  githubSecretsEnc: sql<string | null>`case when nullif(${websites.githubSecretsEnc}, '') is not null then '1' end`,
  notesEnc: sql<string | null>`case when nullif(${websites.notesEnc}, '') is not null then '1' end`,
  updatedAt: websites.updatedAt,
  createdAt: websites.createdAt,
};

function toListItemDTO(
  row: Pick<WebsiteRow, keyof typeof listColumns>,
  customFieldCount: number,
  nowMs = Date.now(),
): WebsiteListItemDTO {
  const status = normalizeStatus(row.status);
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    status,
    techStack: row.techStack ?? "",
    primaryEmail: row.primaryEmail ?? "",
    hostingProvider: row.hostingProvider ?? "",
    registrar: row.registrar ?? "",
    cloudflareTunnelId: row.cloudflareTunnelId ?? "",
    githubVisibility: row.githubVisibility ?? "none",
    githubRepo: row.githubRepo ?? "",
    githubBranch: row.githubBranch ?? "",
    domainExpiresAt: row.domainExpiresAt ?? null,
    sslExpiresAt: row.sslExpiresAt ?? null,
    domainExpiry: evaluateExpiry(row.domainExpiresAt, nowMs),
    sslExpiry: evaluateExpiry(row.sslExpiresAt, nowMs),
    customFieldCount,
    hasEncryptedSecrets: Boolean(
      row.adminCredsEnc ||
        row.dbConfigEnc ||
        row.cpanelConfigEnc ||
        row.mailConfigEnc ||
        row.cloudflareConfigEnc ||
        row.githubSecretsEnc ||
        row.notesEnc,
    ),
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
  };
}

export interface ListWebsitesResult {
  items: WebsiteListItemDTO[];
  counts: {
    all: number;
    live: number;
    localhost: number;
    staging: number;
  };
  expirySummary: ExpirySummary;
}

export async function listWebsites(filters?: {
  status?: WebsiteStatus | "all";
  search?: string;
  alertOnly?: boolean;
  nowMs?: number;
}): Promise<ListWebsitesResult> {
  const db = getDb();
  const now = filters?.nowMs ?? Date.now();

  const [allRows, cfRows] = await Promise.all([
    db.select(listColumns).from(websites).orderBy(desc(websites.updatedAt)),
    db
      .select({ entityId: customFields.entityId, total: count() })
      .from(customFields)
      .where(eq(customFields.entityType, "website"))
      .groupBy(customFields.entityId),
  ]);

  const cfCountMap = new Map<string, number>();
  for (const cf of cfRows) {
    cfCountMap.set(cf.entityId, cf.total);
  }

  const allMapped = allRows.map((row) =>
    toListItemDTO(row, cfCountMap.get(row.id) ?? 0, now),
  );

  const counts = {
    all: allMapped.length,
    live: allMapped.filter((w) => w.status === "live").length,
    localhost: allMapped.filter((w) => w.status === "localhost").length,
    staging: allMapped.filter((w) => w.status === "staging").length,
  };

  const expirySummary = summarizeWebsiteExpiries(
    allRows.map((r) => ({
      id: r.id,
      name: r.name,
      url: r.url,
      domainExpiresAt: r.domainExpiresAt ?? null,
      sslExpiresAt: r.sslExpiresAt ?? null,
    })),
    now,
  );

  let filtered = allMapped;

  if (filters?.status && filters.status !== "all") {
    filtered = filtered.filter((w) => w.status === filters.status);
  }

  if (filters?.alertOnly) {
    filtered = filtered.filter(
      (w) =>
        w.domainExpiry.severity === "expired" ||
        w.domainExpiry.severity === "critical" ||
        w.domainExpiry.severity === "warning" ||
        w.sslExpiry.severity === "expired" ||
        w.sslExpiry.severity === "critical" ||
        w.sslExpiry.severity === "warning",
    );
  }

  const q = filters?.search?.trim().toLowerCase();
  if (q) {
    filtered = filtered.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.url.toLowerCase().includes(q) ||
        w.techStack.toLowerCase().includes(q) ||
        w.primaryEmail.toLowerCase().includes(q) ||
        w.cloudflareTunnelId.toLowerCase().includes(q) ||
        w.githubRepo.toLowerCase().includes(q) ||
        w.hostingProvider.toLowerCase().includes(q) ||
        w.registrar.toLowerCase().includes(q),
    );
  }

  return {
    items: filtered,
    counts,
    expirySummary,
  };
}

export async function getWebsiteById(
  id: string,
  dek: Buffer,
  nowMs = Date.now(),
): Promise<WebsiteDetailDTO | null> {
  const db = getDb();
  const [rows, cfRows] = await Promise.all([
    db.select().from(websites).where(eq(websites.id, id)).limit(1),
    db
      .select()
      .from(customFields)
      .where(
        and(
          eq(customFields.entityType, "website"),
          eq(customFields.entityId, id),
        ),
      )
      .orderBy(asc(customFields.sortOrder), asc(customFields.createdAt)),
  ]);

  const row = rows[0];
  if (!row) return null;

  const adminCreds = safeJsonDecrypt(
    row.adminCredsEnc,
    dek,
    row.id,
    "adminCredsEnc",
    adminCredsSchema,
  );
  if (!adminCreds.url && row.adminUrl) {
    adminCreds.url = row.adminUrl;
  }

  const dbConfig = safeJsonDecrypt(
    row.dbConfigEnc,
    dek,
    row.id,
    "dbConfigEnc",
    dbConfigSchema,
  );

  const cpanelConfig = safeJsonDecrypt(
    row.cpanelConfigEnc,
    dek,
    row.id,
    "cpanelConfigEnc",
    cpanelConfigSchema,
  );

  const mailConfig = safeJsonDecrypt(
    row.mailConfigEnc,
    dek,
    row.id,
    "mailConfigEnc",
    mailConfigSchema,
  );

  const cloudflareConfig = safeJsonDecrypt(
    row.cloudflareConfigEnc,
    dek,
    row.id,
    "cloudflareConfigEnc",
    cloudflareConfigSchema,
  );
  if (!cloudflareConfig.tunnelId && row.cloudflareTunnelId) {
    cloudflareConfig.tunnelId = row.cloudflareTunnelId;
  }

  const githubSecretsPlain = decryptField(
    row.githubSecretsEnc,
    dek,
    "websites",
    row.id,
    "githubSecretsEnc",
  );
  let tokenOrSshNotes = "";
  if (githubSecretsPlain) {
    try {
      const parsed = JSON.parse(githubSecretsPlain) as { tokenOrSshNotes?: string };
      tokenOrSshNotes = parsed.tokenOrSshNotes ?? "";
    } catch {
      tokenOrSshNotes = githubSecretsPlain;
    }
  }

  const githubConfig = githubConfigSchema.parse({
    visibility: row.githubVisibility ?? "none",
    repo: row.githubRepo ?? "",
    branch: row.githubBranch ?? "",
    tokenOrSshNotes,
  });

  const notes =
    decryptField(row.notesEnc, dek, "websites", row.id, "notesEnc") ?? "";

  const decryptedCustomFields: WebsiteCustomFieldDTO[] = cfRows.map((cf) => ({
    id: cf.id,
    fieldName: cf.fieldName,
    fieldType: (
      ["text", "secret", "url", "number", "date"].includes(cf.fieldType)
        ? cf.fieldType
        : "text"
    ) as WebsiteCustomFieldType,
    isEncrypted: cf.isEncrypted,
    value: decryptCustomFieldValue(cf, dek) ?? "",
    sortOrder: cf.sortOrder,
  }));

  const base = toListItemDTO(row, decryptedCustomFields.length, nowMs);

  return {
    ...base,
    adminCreds,
    dbConfig,
    cpanelConfig,
    mailConfig,
    cloudflareConfig,
    githubConfig,
    notes,
    customFields: decryptedCustomFields,
  };
}

function buildEncryptedColumns(
  id: string,
  input: WebsiteMutationInput,
  dek: Buffer,
) {
  const hasAny = (obj: Record<string, unknown>) =>
    Object.values(obj).some((v) => typeof v === "string" && v.trim().length > 0);

  const adminCredsEnc = hasAny(input.adminCreds)
    ? encryptField(
        JSON.stringify(input.adminCreds),
        dek,
        "websites",
        id,
        "adminCredsEnc",
      )
    : null;

  const dbConfigEnc = hasAny(input.dbConfig)
    ? encryptField(
        JSON.stringify(input.dbConfig),
        dek,
        "websites",
        id,
        "dbConfigEnc",
      )
    : null;

  const cpanelConfigEnc = hasAny(input.cpanelConfig)
    ? encryptField(
        JSON.stringify(input.cpanelConfig),
        dek,
        "websites",
        id,
        "cpanelConfigEnc",
      )
    : null;

  const mailHasData =
    input.mailConfig.mode !== "none" ||
    Boolean(
      input.mailConfig.smtpHost ||
        input.mailConfig.smtpUser ||
        input.mailConfig.smtpPassword ||
        input.mailConfig.graphTenantId ||
        input.mailConfig.graphClientId ||
        input.mailConfig.graphClientSecret ||
        input.mailConfig.senderEmail ||
        input.mailConfig.notes,
    );

  const mailConfigEnc = mailHasData
    ? encryptField(
        JSON.stringify(input.mailConfig),
        dek,
        "websites",
        id,
        "mailConfigEnc",
      )
    : null;

  const cloudflareConfigEnc = hasAny(input.cloudflareConfig)
    ? encryptField(
        JSON.stringify(input.cloudflareConfig),
        dek,
        "websites",
        id,
        "cloudflareConfigEnc",
      )
    : null;

  const githubSecretsEnc = input.githubConfig.tokenOrSshNotes.trim()
    ? encryptField(
        JSON.stringify({ tokenOrSshNotes: input.githubConfig.tokenOrSshNotes }),
        dek,
        "websites",
        id,
        "githubSecretsEnc",
      )
    : null;

  const notesEnc = input.notes.trim()
    ? encryptField(input.notes, dek, "websites", id, "notesEnc")
    : null;

  return {
    adminCredsEnc,
    dbConfigEnc,
    cpanelConfigEnc,
    mailConfigEnc,
    cloudflareConfigEnc,
    githubSecretsEnc,
    notesEnc,
  };
}

function fieldStatements(
  websiteId: string,
  fields: WebsiteCustomFieldInput[],
  dek: Buffer,
  now: number,
) {
  const db = getDb();

  const remove = db
    .delete(customFields)
    .where(
      and(
        eq(customFields.entityType, "website"),
        eq(customFields.entityId, websiteId),
      ),
    );

  const rows = fields.map((field, i) => {
    const cfId = field.id && field.id.trim() ? field.id.trim() : crypto.randomUUID();
    const shouldEncrypt = field.isEncrypted || field.fieldType === "secret";
    const { valuePlain, valueEnc } = encryptCustomFieldValue(
      field.value,
      shouldEncrypt,
      dek,
      cfId,
    );

    return {
      id: cfId,
      entityType: "website" as const,
      entityId: websiteId,
      fieldName: field.fieldName.trim(),
      fieldType: shouldEncrypt ? "secret" as const : field.fieldType,
      isEncrypted: shouldEncrypt,
      valuePlain,
      valueEnc,
      sortOrder: i,
      createdAt: now,
      updatedAt: now,
    };
  });
  return rows.length ? [remove, db.insert(customFields).values(rows)] : [remove];
}

export async function createWebsite(
  input: WebsiteMutationInput,
  dek: Buffer,
): Promise<WebsiteDetailDTO> {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = Date.now();
  const enc = buildEncryptedColumns(id, input, dek);

  const insert = db.insert(websites).values({
    id,
    name: input.name.trim(),
    url: input.url.trim(),
    environment: mapStatusToEnvironment(input.status),
    status: input.status,
    techStack: input.techStack.trim() || null,
    primaryEmail: input.primaryEmail.trim() || null,
    hostingProvider: input.hostingProvider.trim() || null,
    registrar: input.registrar.trim() || null,
    domainExpiresAt: parseDateInputToEpochMs(input.domainExpiresAt),
    sslExpiresAt: parseDateInputToEpochMs(input.sslExpiresAt),
    adminUrl: input.adminCreds.url.trim() || null,
    cloudflareTunnelId: input.cloudflareConfig.tunnelId.trim() || null,
    githubVisibility: input.githubConfig.visibility,
    githubRepo: input.githubConfig.repo.trim() || null,
    githubBranch: input.githubConfig.branch.trim() || null,
    adminCredsEnc: enc.adminCredsEnc,
    dbConfigEnc: enc.dbConfigEnc,
    cpanelConfigEnc: enc.cpanelConfigEnc,
    mailConfigEnc: enc.mailConfigEnc,
    cloudflareConfigEnc: enc.cloudflareConfigEnc,
    githubSecretsEnc: enc.githubSecretsEnc,
    notesEnc: enc.notesEnc,
    apiKeyEnc: null,
    tags: "[]",
    createdAt: now,
    updatedAt: now,
  });

  await atomic([insert, ...fieldStatements(id, input.customFields, dek, now)]);

  await recordAuditEvent("WEBSITE_CREATED", {
    websiteId: id,
    name: input.name.trim(),
    status: input.status,
    customFieldsCount: input.customFields.length,
  });

  const created = await getWebsiteById(id, dek);
  if (!created) {
    throw new Error("Failed to reload created website");
  }
  return created;
}

export async function updateWebsite(
  id: string,
  input: WebsiteMutationInput,
  dek: Buffer,
): Promise<WebsiteDetailDTO | null> {
  const db = getDb();
  const existing = await db
    .select({ id: websites.id })
    .from(websites)
    .where(eq(websites.id, id))
    .limit(1);

  if (!existing[0]) return null;

  const now = Date.now();
  const enc = buildEncryptedColumns(id, input, dek);

  const update = db
    .update(websites)
    .set({
      name: input.name.trim(),
      url: input.url.trim(),
      environment: mapStatusToEnvironment(input.status),
      status: input.status,
      techStack: input.techStack.trim() || null,
      primaryEmail: input.primaryEmail.trim() || null,
      hostingProvider: input.hostingProvider.trim() || null,
      registrar: input.registrar.trim() || null,
      domainExpiresAt: parseDateInputToEpochMs(input.domainExpiresAt),
      sslExpiresAt: parseDateInputToEpochMs(input.sslExpiresAt),
      adminUrl: input.adminCreds.url.trim() || null,
      cloudflareTunnelId: input.cloudflareConfig.tunnelId.trim() || null,
      githubVisibility: input.githubConfig.visibility,
      githubRepo: input.githubConfig.repo.trim() || null,
      githubBranch: input.githubConfig.branch.trim() || null,
      adminCredsEnc: enc.adminCredsEnc,
      dbConfigEnc: enc.dbConfigEnc,
      cpanelConfigEnc: enc.cpanelConfigEnc,
      mailConfigEnc: enc.mailConfigEnc,
      cloudflareConfigEnc: enc.cloudflareConfigEnc,
      githubSecretsEnc: enc.githubSecretsEnc,
      notesEnc: enc.notesEnc,
      updatedAt: now,
    })
    .where(eq(websites.id, id));

  await atomic([update.returning({ id: websites.id }), ...fieldStatements(id, input.customFields, dek, now)]);

  await recordAuditEvent("WEBSITE_UPDATED", {
    websiteId: id,
    name: input.name.trim(),
    status: input.status,
    customFieldsCount: input.customFields.length,
  });

  return getWebsiteById(id, dek);
}

export async function deleteWebsite(id: string): Promise<boolean> {
  const db = getDb();
  const existing = await db
    .select({ id: websites.id, name: websites.name })
    .from(websites)
    .where(eq(websites.id, id))
    .limit(1);

  if (!existing[0]) return false;

  await atomic([
    db
    .delete(customFields)
    .where(
      and(
        eq(customFields.entityType, "website"),
        eq(customFields.entityId, id),
      ),
    ),
    db.delete(websites).where(eq(websites.id, id)),
  ]);

  await recordAuditEvent("WEBSITE_DELETED", {
    websiteId: id,
    name: existing[0].name,
  });

  return true;
}

export async function addWebsiteCustomField(
  websiteId: string,
  field: WebsiteCustomFieldInput,
  dek: Buffer,
): Promise<WebsiteCustomFieldDTO | null> {
  const db = getDb();
  const existing = await db
    .select({ id: websites.id })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);

  if (!existing[0]) return null;

  const existingFields = await db
    .select({ id: customFields.id })
    .from(customFields)
    .where(
      and(
        eq(customFields.entityType, "website"),
        eq(customFields.entityId, websiteId),
      ),
    );

  const now = Date.now();
  const cfId = crypto.randomUUID();
  const shouldEncrypt = field.isEncrypted || field.fieldType === "secret";
  const { valuePlain, valueEnc } = encryptCustomFieldValue(
    field.value,
    shouldEncrypt,
    dek,
    cfId,
  );

  await db.insert(customFields).values({
    id: cfId,
    entityType: "website",
    entityId: websiteId,
    fieldName: field.fieldName.trim(),
    fieldType: shouldEncrypt ? "secret" : field.fieldType,
    isEncrypted: shouldEncrypt,
    valuePlain,
    valueEnc,
    sortOrder: existingFields.length,
    createdAt: now,
    updatedAt: now,
  });

  await db
    .update(websites)
    .set({ updatedAt: now })
    .where(eq(websites.id, websiteId));

  return {
    id: cfId,
    fieldName: field.fieldName.trim(),
    fieldType: shouldEncrypt ? "secret" : field.fieldType,
    isEncrypted: shouldEncrypt,
    value: field.value,
    sortOrder: existingFields.length,
  };
}

export async function deleteWebsiteCustomField(
  websiteId: string,
  fieldId: string,
): Promise<boolean> {
  const db = getDb();
  const found = await db
    .select({ id: customFields.id })
    .from(customFields)
    .where(
      and(
        eq(customFields.id, fieldId),
        eq(customFields.entityType, "website"),
        eq(customFields.entityId, websiteId),
      ),
    )
    .limit(1);

  if (!found[0]) return false;

  await db.delete(customFields).where(eq(customFields.id, fieldId));
  await db
    .update(websites)
    .set({ updatedAt: Date.now() })
    .where(eq(websites.id, websiteId));

  return true;
}
