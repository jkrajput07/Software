import crypto from "node:crypto";
import { and, desc, eq, isNull, ilike, or } from "drizzle-orm";
import { atomic, getDb } from "@/db";
import { envConfigs, type EnvConfigRow } from "@/db/schema";
import { decryptField, encryptField } from "./vault-helpers";
import { recordAuditEvent } from "./audit";
import {
  inferConfigFormat,
  type EnvConfigCreateInput,
  type EnvConfigDetailDTO,
  type EnvConfigEntityType,
  type EnvConfigFormat,
  type EnvConfigSummaryDTO,
} from "./env-config-types";

function toSummaryDTO(row: EnvConfigRow): EnvConfigSummaryDTO {
  return {
    id: row.id,
    entityType: row.entityType,
    entityId: row.entityId,
    entityName: row.entityName,
    filename: row.filename,
    fileFormat: row.fileFormat,
    environment: row.environment,
    version: row.version,
    isLatest: Boolean(row.isLatest),
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface ListEnvConfigsOptions {
  entityType?: EnvConfigEntityType | "all";
  entityId?: string;
  fileFormat?: EnvConfigFormat | "all";
  search?: string;
  latestOnly?: boolean;
}

export async function listEnvConfigs(
  options: ListEnvConfigsOptions = {},
): Promise<{ configs: EnvConfigSummaryDTO[]; total: number }> {
  const db = getDb();
  const conditions = [];

  if (options.entityType && options.entityType !== "all") {
    conditions.push(eq(envConfigs.entityType, options.entityType));
  }
  if (options.entityId) {
    conditions.push(eq(envConfigs.entityId, options.entityId));
  }
  if (options.fileFormat && options.fileFormat !== "all") {
    conditions.push(eq(envConfigs.fileFormat, options.fileFormat));
  }
  if (options.latestOnly !== false) {
    conditions.push(eq(envConfigs.isLatest, true));
  }
  if (options.search && options.search.trim()) {
    const pattern = `%${options.search.trim()}%`;
    conditions.push(
      or(
        ilike(envConfigs.filename, pattern),
        ilike(envConfigs.entityName, pattern),
        ilike(envConfigs.notes, pattern),
      ),
    );
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(envConfigs)
          .where(and(...conditions))
          .orderBy(desc(envConfigs.updatedAt))
      : await db.select().from(envConfigs).orderBy(desc(envConfigs.updatedAt));

  return {
    configs: rows.map(toSummaryDTO),
    total: rows.length,
  };
}

export async function getEnvConfigById(
  id: string,
  dek: Buffer,
): Promise<EnvConfigDetailDTO | null> {
  const db = getDb();
  const [row] = await db.select().from(envConfigs).where(eq(envConfigs.id, id));
  if (!row) return null;

  const content =
    decryptField(row.contentEnc, dek, "env_configs", row.id, "contentEnc") ?? "";

  const versionMatch = row.entityId
    ? and(
        eq(envConfigs.entityType, row.entityType),
        eq(envConfigs.entityId, row.entityId),
        eq(envConfigs.filename, row.filename),
        eq(envConfigs.environment, row.environment),
      )
    : and(
        eq(envConfigs.entityType, row.entityType),
        isNull(envConfigs.entityId),
        eq(envConfigs.filename, row.filename),
        eq(envConfigs.environment, row.environment),
      );

  const siblings = await db
    .select({
      id: envConfigs.id,
      version: envConfigs.version,
      isLatest: envConfigs.isLatest,
      notes: envConfigs.notes,
      createdAt: envConfigs.createdAt,
    })
    .from(envConfigs)
    .where(versionMatch)
    .orderBy(desc(envConfigs.version));

  return {
    ...toSummaryDTO(row),
    content,
    versions: siblings.map((v) => ({
      id: v.id,
      version: v.version,
      isLatest: Boolean(v.isLatest),
      notes: v.notes,
      createdAt: v.createdAt,
    })),
  };
}

export async function createEnvConfigSnapshot(
  input: EnvConfigCreateInput,
  dek: Buffer,
): Promise<EnvConfigDetailDTO> {
  const db = getDb();
  const now = Date.now();
  const id = crypto.randomUUID();
  const entityId = input.entityId?.trim() || null;
  const entityName = input.entityName?.trim() || null;
  const fileFormat = input.fileFormat ?? inferConfigFormat(input.filename);

  const matchCond = entityId
    ? and(
        eq(envConfigs.entityType, input.entityType),
        eq(envConfigs.entityId, entityId),
        eq(envConfigs.filename, input.filename),
        eq(envConfigs.environment, input.environment),
      )
    : and(
        eq(envConfigs.entityType, input.entityType),
        isNull(envConfigs.entityId),
        eq(envConfigs.filename, input.filename),
        eq(envConfigs.environment, input.environment),
      );

  const existing = await db
    .select({ id: envConfigs.id, version: envConfigs.version })
    .from(envConfigs)
    .where(matchCond)
    .orderBy(desc(envConfigs.version));

  const nextVersion = existing.length > 0 ? existing[0].version + 1 : 1;

  const contentEnc = encryptField(
    input.content,
    dek,
    "env_configs",
    id,
    "contentEnc",
  );
  if (!contentEnc) {
    throw new Error("Failed to encrypt configuration content");
  }

  await atomic([
    db.update(envConfigs).set({ isLatest: false, updatedAt: now })
      .where(and(matchCond, eq(envConfigs.isLatest, true))),
    db.insert(envConfigs).values({
      id,
      entityType: input.entityType,
      entityId,
      entityName,
      filename: input.filename,
      fileFormat,
      environment: input.environment,
      version: nextVersion,
      isLatest: true,
      contentEnc,
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    }),
  ]);

  await recordAuditEvent("ENV_CONFIG_CREATED", {
    filename: input.filename,
    version: nextVersion,
    environment: input.environment,
  });

  const created = await getEnvConfigById(id, dek);
  if (!created) throw new Error("Failed to load created config snapshot");
  return created;
}

export async function deleteEnvConfig(id: string): Promise<boolean> {
  const db = getDb();
  const [row] = await db.select().from(envConfigs).where(eq(envConfigs.id, id));
  if (!row) return false;

  const deletion = db.delete(envConfigs).where(eq(envConfigs.id, id));
  let previousId: string | undefined;

  if (row.isLatest) {
    const matchCond = row.entityId
      ? and(
          eq(envConfigs.entityType, row.entityType),
          eq(envConfigs.entityId, row.entityId),
          eq(envConfigs.filename, row.filename),
          eq(envConfigs.environment, row.environment),
        )
      : and(
          eq(envConfigs.entityType, row.entityType),
          isNull(envConfigs.entityId),
          eq(envConfigs.filename, row.filename),
          eq(envConfigs.environment, row.environment),
        );

    const [, previous] = await db.select({ id: envConfigs.id }).from(envConfigs)
      .where(matchCond).orderBy(desc(envConfigs.version)).limit(2);
    previousId = previous?.id;
  }
  await atomic(previousId ? [deletion, db.update(envConfigs)
    .set({ isLatest: true, updatedAt: Date.now() })
    .where(eq(envConfigs.id, previousId))] : [deletion]);

  await recordAuditEvent("ENV_CONFIG_DELETED", {
    filename: row.filename,
    version: row.version,
  });
  return true;
}
