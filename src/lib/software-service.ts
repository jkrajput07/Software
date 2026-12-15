import crypto from "node:crypto";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { atomic, getDb } from "@/db";
import { customFields, software, type SoftwareRow } from "@/db/schema";
import { recordAuditEvent } from "./audit";
import {
  decryptCustomFieldValue,
  decryptField,
  encryptCustomFieldValue,
  encryptField,
} from "./vault-helpers";
import {
  dbConfigSchema,
  githubConfigSchema,
  mailConfigSchema,
  type WebsiteCustomFieldType,
} from "./website-types";
import {
  apisConfigSchema,
  serverDetailsSchema,
  type ServerHealthStatus,
  type SoftwareCustomFieldDTO,
  type SoftwareCustomFieldInput,
  type SoftwareDetailDTO,
  type SoftwareHosting,
  type SoftwareListItemDTO,
  type SoftwareMutationInput,
} from "./software-types";

function normalizeHosting(raw: string): SoftwareHosting {
  if (raw === "live" || raw === "localhost" || raw === "company_server") {
    return raw;
  }
  return "live";
}

function normalizeHealth(raw: string): ServerHealthStatus {
  if (
    raw === "healthy" ||
    raw === "warning" ||
    raw === "critical" ||
    raw === "offline"
  ) {
    return raw;
  }
  return "healthy";
}

function safeJsonDecrypt<T>(
  envelope: string | null | undefined,
  dek: Buffer,
  softwareId: string,
  fieldName: string,
  parser: { parse: (v: unknown) => T },
): T {
  const plain = decryptField(envelope, dek, "software", softwareId, fieldName);
  if (!plain) return parser.parse({});
  try {
    return parser.parse(JSON.parse(plain));
  } catch {
    return parser.parse({});
  }
}

// List views need presence indicators only. Keep encrypted payloads in the database.
const listColumns = {
  id: software.id,
  name: software.name,
  version: software.version,
  hosting: software.hosting,
  domain: software.domain,
  techStack: software.techStack,
  serverIp: software.serverIp,
  serverOs: software.serverOs,
  serverSpecs: software.serverSpecs,
  serverHealthStatus: software.serverHealthStatus,
  serverHealthNotes: software.serverHealthNotes,
  buildCommand: software.buildCommand,
  githubVisibility: software.githubVisibility,
  githubRepo: software.githubRepo,
  githubBranch: software.githubBranch,
  serverDetailsEnc: sql<string | null>`case when nullif(${software.serverDetailsEnc}, '') is not null then '1' end`,
  dbConfigEnc: sql<string | null>`case when nullif(${software.dbConfigEnc}, '') is not null then '1' end`,
  apisConfigEnc: sql<string | null>`case when nullif(${software.apisConfigEnc}, '') is not null then '1' end`,
  mailConfigEnc: sql<string | null>`case when nullif(${software.mailConfigEnc}, '') is not null then '1' end`,
  githubSecretsEnc: sql<string | null>`case when nullif(${software.githubSecretsEnc}, '') is not null then '1' end`,
  notesEnc: sql<string | null>`case when nullif(${software.notesEnc}, '') is not null then '1' end`,
  updatedAt: software.updatedAt,
  createdAt: software.createdAt,
};

function toListItemDTO(
  row: Pick<SoftwareRow, keyof typeof listColumns>,
  customFieldCount: number,
): SoftwareListItemDTO {
  return {
    id: row.id,
    name: row.name,
    version: row.version ?? "",
    hosting: normalizeHosting(row.hosting),
    domain: row.domain ?? "",
    techStack: row.techStack ?? "",
    serverIp: row.serverIp ?? "",
    serverOs: row.serverOs ?? "",
    serverSpecs: row.serverSpecs ?? "",
    serverHealthStatus: normalizeHealth(row.serverHealthStatus),
    serverHealthNotes: row.serverHealthNotes ?? "",
    buildCommand: row.buildCommand ?? "",
    githubVisibility: row.githubVisibility ?? "none",
    githubRepo: row.githubRepo ?? "",
    githubBranch: row.githubBranch ?? "",
    customFieldCount,
    hasEncryptedSecrets: Boolean(
      row.serverDetailsEnc ||
        row.dbConfigEnc ||
        row.apisConfigEnc ||
        row.mailConfigEnc ||
        row.githubSecretsEnc ||
        row.notesEnc,
    ),
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
  };
}

export interface ListSoftwareResult {
  items: SoftwareListItemDTO[];
  counts: {
    all: number;
    live: number;
    localhost: number;
    company_server: number;
  };
  healthSummary: {
    healthy: number;
    warning: number;
    critical: number;
    offline: number;
    issues: number;
  };
}

export async function listSoftware(filters?: {
  hosting?: SoftwareHosting | "all";
  health?: ServerHealthStatus | "all" | "issues";
  search?: string;
}): Promise<ListSoftwareResult> {
  const db = getDb();

  const [allRows, cfRows] = await Promise.all([
    db.select(listColumns).from(software).orderBy(desc(software.updatedAt)),
    db
      .select({ entityId: customFields.entityId, total: count() })
      .from(customFields)
      .where(eq(customFields.entityType, "software"))
      .groupBy(customFields.entityId),
  ]);

  const cfCountMap = new Map<string, number>();
  for (const cf of cfRows) {
    cfCountMap.set(cf.entityId, cf.total);
  }

  const allMapped = allRows.map((row) =>
    toListItemDTO(row, cfCountMap.get(row.id) ?? 0),
  );

  const counts = {
    all: allMapped.length,
    live: allMapped.filter((s) => s.hosting === "live").length,
    localhost: allMapped.filter((s) => s.hosting === "localhost").length,
    company_server: allMapped.filter((s) => s.hosting === "company_server").length,
  };

  const healthy = allMapped.filter((s) => s.serverHealthStatus === "healthy").length;
  const warning = allMapped.filter((s) => s.serverHealthStatus === "warning").length;
  const critical = allMapped.filter((s) => s.serverHealthStatus === "critical").length;
  const offline = allMapped.filter((s) => s.serverHealthStatus === "offline").length;

  let filtered = allMapped;

  if (filters?.hosting && filters.hosting !== "all") {
    filtered = filtered.filter((s) => s.hosting === filters.hosting);
  }

  if (filters?.health === "issues") {
    filtered = filtered.filter((s) => s.serverHealthStatus !== "healthy");
  } else if (filters?.health && filters.health !== "all") {
    filtered = filtered.filter((s) => s.serverHealthStatus === filters.health);
  }

  const q = filters?.search?.trim().toLowerCase();
  if (q) {
    filtered = filtered.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.version.toLowerCase().includes(q) ||
        s.domain.toLowerCase().includes(q) ||
        s.techStack.toLowerCase().includes(q) ||
        s.serverIp.toLowerCase().includes(q) ||
        s.serverOs.toLowerCase().includes(q) ||
        s.serverSpecs.toLowerCase().includes(q) ||
        s.githubRepo.toLowerCase().includes(q) ||
        s.buildCommand.toLowerCase().includes(q),
    );
  }

  return {
    items: filtered,
    counts,
    healthSummary: {
      healthy,
      warning,
      critical,
      offline,
      issues: warning + critical + offline,
    },
  };
}

export async function getSoftwareById(
  id: string,
  dek: Buffer,
): Promise<SoftwareDetailDTO | null> {
  const db = getDb();
  const [rows, cfRows] = await Promise.all([
    db.select().from(software).where(eq(software.id, id)).limit(1),
    db
      .select()
      .from(customFields)
      .where(
        and(
          eq(customFields.entityType, "software"),
          eq(customFields.entityId, id),
        ),
      )
      .orderBy(asc(customFields.sortOrder), asc(customFields.createdAt)),
  ]);

  const row = rows[0];
  if (!row) return null;

  const serverDetails = safeJsonDecrypt(
    row.serverDetailsEnc,
    dek,
    row.id,
    "serverDetailsEnc",
    serverDetailsSchema,
  );
  if (!serverDetails.ip && row.serverIp) serverDetails.ip = row.serverIp;
  if (!serverDetails.os && row.serverOs) serverDetails.os = row.serverOs;
  if (!serverDetails.specs && row.serverSpecs) serverDetails.specs = row.serverSpecs;

  const dbConfig = safeJsonDecrypt(
    row.dbConfigEnc,
    dek,
    row.id,
    "dbConfigEnc",
    dbConfigSchema,
  );

  const apisConfig = safeJsonDecrypt(
    row.apisConfigEnc,
    dek,
    row.id,
    "apisConfigEnc",
    apisConfigSchema,
  );

  const mailConfig = safeJsonDecrypt(
    row.mailConfigEnc,
    dek,
    row.id,
    "mailConfigEnc",
    mailConfigSchema,
  );

  const githubPlain = decryptField(
    row.githubSecretsEnc,
    dek,
    "software",
    row.id,
    "githubSecretsEnc",
  );
  let tokenOrSshNotes = "";
  if (githubPlain) {
    try {
      const parsed = JSON.parse(githubPlain) as { tokenOrSshNotes?: string };
      tokenOrSshNotes = parsed.tokenOrSshNotes ?? "";
    } catch {
      tokenOrSshNotes = githubPlain;
    }
  }

  const githubConfig = githubConfigSchema.parse({
    visibility: row.githubVisibility ?? "none",
    repo: row.githubRepo ?? "",
    branch: row.githubBranch ?? "",
    tokenOrSshNotes,
  });

  const notes =
    decryptField(row.notesEnc, dek, "software", row.id, "notesEnc") ?? "";

  const decryptedCustomFields: SoftwareCustomFieldDTO[] = cfRows.map((cf) => ({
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

  return {
    ...toListItemDTO(row, decryptedCustomFields.length),
    serverDetails,
    dbConfig,
    apisConfig,
    mailConfig,
    githubConfig,
    notes,
    customFields: decryptedCustomFields,
  };
}

function buildEncryptedSoftwareColumns(
  id: string,
  input: SoftwareMutationInput,
  dek: Buffer,
) {
  const hasAny = (obj: Record<string, unknown>) =>
    Object.values(obj).some((v) => typeof v === "string" && v.trim().length > 0);

  const serverDetailsEnc = hasAny(input.serverDetails)
    ? encryptField(
        JSON.stringify(input.serverDetails),
        dek,
        "software",
        id,
        "serverDetailsEnc",
      )
    : null;

  const dbConfigEnc = hasAny(input.dbConfig)
    ? encryptField(
        JSON.stringify(input.dbConfig),
        dek,
        "software",
        id,
        "dbConfigEnc",
      )
    : null;

  const apisConfigEnc = hasAny(input.apisConfig)
    ? encryptField(
        JSON.stringify(input.apisConfig),
        dek,
        "software",
        id,
        "apisConfigEnc",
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
        "software",
        id,
        "mailConfigEnc",
      )
    : null;

  const githubSecretsEnc = input.githubConfig.tokenOrSshNotes.trim()
    ? encryptField(
        JSON.stringify({ tokenOrSshNotes: input.githubConfig.tokenOrSshNotes }),
        dek,
        "software",
        id,
        "githubSecretsEnc",
      )
    : null;

  const notesEnc = input.notes.trim()
    ? encryptField(input.notes, dek, "software", id, "notesEnc")
    : null;

  return {
    serverDetailsEnc,
    dbConfigEnc,
    apisConfigEnc,
    mailConfigEnc,
    githubSecretsEnc,
    notesEnc,
  };
}

function fieldStatements(
  softwareId: string,
  fields: SoftwareCustomFieldInput[],
  dek: Buffer,
  now: number,
) {
  const db = getDb();
  const remove = db
    .delete(customFields)
    .where(
      and(
        eq(customFields.entityType, "software"),
        eq(customFields.entityId, softwareId),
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
      entityType: "software" as const,
      entityId: softwareId,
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

export async function createSoftware(
  input: SoftwareMutationInput,
  dek: Buffer,
): Promise<SoftwareDetailDTO> {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = Date.now();
  const enc = buildEncryptedSoftwareColumns(id, input, dek);

  const insert = db.insert(software).values({
    id,
    name: input.name.trim(),
    version: input.version.trim() || null,
    hosting: input.hosting,
    domain: input.domain.trim() || null,
    techStack: input.techStack.trim() || null,
    serverIp: input.serverDetails.ip.trim() || null,
    serverOs: input.serverDetails.os.trim() || null,
    serverSpecs: input.serverDetails.specs.trim() || null,
    serverHealthStatus: input.serverHealthStatus,
    serverHealthNotes: input.serverHealthNotes.trim() || null,
    buildCommand: input.buildCommand.trim() || null,
    githubVisibility: input.githubConfig.visibility,
    githubRepo: input.githubConfig.repo.trim() || null,
    githubBranch: input.githubConfig.branch.trim() || null,
    serverDetailsEnc: enc.serverDetailsEnc,
    dbConfigEnc: enc.dbConfigEnc,
    apisConfigEnc: enc.apisConfigEnc,
    mailConfigEnc: enc.mailConfigEnc,
    githubSecretsEnc: enc.githubSecretsEnc,
    notesEnc: enc.notesEnc,
    createdAt: now,
    updatedAt: now,
  });

  await atomic([insert, ...fieldStatements(id, input.customFields, dek, now)]);

  await recordAuditEvent("SOFTWARE_CREATED", {
    softwareId: id,
    name: input.name.trim(),
    hosting: input.hosting,
  });

  const created = await getSoftwareById(id, dek);
  if (!created) throw new Error("Failed to reload created software");
  return created;
}

export async function updateSoftware(
  id: string,
  input: SoftwareMutationInput,
  dek: Buffer,
): Promise<SoftwareDetailDTO | null> {
  const db = getDb();
  const existing = await db
    .select({ id: software.id })
    .from(software)
    .where(eq(software.id, id))
    .limit(1);

  if (!existing[0]) return null;

  const now = Date.now();
  const enc = buildEncryptedSoftwareColumns(id, input, dek);

  const update = db
    .update(software)
    .set({
      name: input.name.trim(),
      version: input.version.trim() || null,
      hosting: input.hosting,
      domain: input.domain.trim() || null,
      techStack: input.techStack.trim() || null,
      serverIp: input.serverDetails.ip.trim() || null,
      serverOs: input.serverDetails.os.trim() || null,
      serverSpecs: input.serverDetails.specs.trim() || null,
      serverHealthStatus: input.serverHealthStatus,
      serverHealthNotes: input.serverHealthNotes.trim() || null,
      buildCommand: input.buildCommand.trim() || null,
      githubVisibility: input.githubConfig.visibility,
      githubRepo: input.githubConfig.repo.trim() || null,
      githubBranch: input.githubConfig.branch.trim() || null,
      serverDetailsEnc: enc.serverDetailsEnc,
      dbConfigEnc: enc.dbConfigEnc,
      apisConfigEnc: enc.apisConfigEnc,
      mailConfigEnc: enc.mailConfigEnc,
      githubSecretsEnc: enc.githubSecretsEnc,
      notesEnc: enc.notesEnc,
      updatedAt: now,
    })
    .where(eq(software.id, id));

  await atomic([update.returning({ id: software.id }), ...fieldStatements(id, input.customFields, dek, now)]);

  await recordAuditEvent("SOFTWARE_UPDATED", {
    softwareId: id,
    name: input.name.trim(),
    hosting: input.hosting,
  });

  return getSoftwareById(id, dek);
}

export async function deleteSoftware(id: string): Promise<boolean> {
  const db = getDb();
  const existing = await db
    .select({ id: software.id, name: software.name })
    .from(software)
    .where(eq(software.id, id))
    .limit(1);

  if (!existing[0]) return false;

  await atomic([
    db
    .delete(customFields)
    .where(
      and(
        eq(customFields.entityType, "software"),
        eq(customFields.entityId, id),
      ),
    ),
    db.delete(software).where(eq(software.id, id)),
  ]);

  await recordAuditEvent("SOFTWARE_DELETED", {
    softwareId: id,
    name: existing[0].name,
  });

  return true;
}

export async function addSoftwareCustomField(
  softwareId: string,
  field: SoftwareCustomFieldInput,
  dek: Buffer,
): Promise<SoftwareCustomFieldDTO | null> {
  const db = getDb();
  const existing = await db
    .select({ id: software.id })
    .from(software)
    .where(eq(software.id, softwareId))
    .limit(1);

  if (!existing[0]) return null;

  const existingFields = await db
    .select({ id: customFields.id })
    .from(customFields)
    .where(
      and(
        eq(customFields.entityType, "software"),
        eq(customFields.entityId, softwareId),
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
    entityType: "software",
    entityId: softwareId,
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
    .update(software)
    .set({ updatedAt: now })
    .where(eq(software.id, softwareId));

  return {
    id: cfId,
    fieldName: field.fieldName.trim(),
    fieldType: shouldEncrypt ? "secret" : field.fieldType,
    isEncrypted: shouldEncrypt,
    value: field.value,
    sortOrder: existingFields.length,
  };
}

export async function deleteSoftwareCustomField(
  softwareId: string,
  fieldId: string,
): Promise<boolean> {
  const db = getDb();
  const found = await db
    .select({ id: customFields.id })
    .from(customFields)
    .where(
      and(
        eq(customFields.id, fieldId),
        eq(customFields.entityType, "software"),
        eq(customFields.entityId, softwareId),
      ),
    )
    .limit(1);

  if (!found[0]) return false;

  await db.delete(customFields).where(eq(customFields.id, fieldId));
  await db
    .update(software)
    .set({ updatedAt: Date.now() })
    .where(eq(software.id, softwareId));
  return true;
}
