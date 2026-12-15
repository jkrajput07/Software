import crypto from "node:crypto";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLogs, type AuditLogRow } from "@/db/schema";

export type AuditEventType =
  | "VAULT_SETUP_STARTED"
  | "VAULT_INITIALIZED"
  | "LOGIN_PASSWORD_OK"
  | "LOGIN_FAILED"
  | "MFA_VERIFIED"
  | "MFA_FAILED"
  | "RECOVERY_CODE_USED"
  | "SESSION_LOCKED"
  | "SESSION_LOGOUT"
  | "SETTINGS_UPDATED"
  | "WEBSITE_CREATED"
  | "WEBSITE_UPDATED"
  | "WEBSITE_DELETED"
  | "SOFTWARE_CREATED"
  | "SOFTWARE_UPDATED"
  | "SOFTWARE_DELETED"
  | "DATA_ENTRY_CREATED"
  | "DATA_ENTRY_UPDATED"
  | "DATA_ENTRY_DELETED"
  | "PASSWORD_CREATED"
  | "PASSWORD_UPDATED"
  | "PASSWORD_DELETED"
  | "ENV_CONFIG_CREATED"
  | "ENV_CONFIG_DELETED"
  | "INCIDENT_CREATED"
  | "INCIDENT_DELETED"
  | "RUNBOOK_CREATED"
  | "RUNBOOK_UPDATED"
  | "RUNBOOK_DELETED";

export async function recordAuditEvent(
  eventType: AuditEventType,
  details?: Record<string, unknown>,
  actor = "operator",
): Promise<void> {
  const db = getDb();
  await db.insert(auditLogs).values({
    id: crypto.randomUUID(),
    eventType,
    actor,
    details: details ? JSON.stringify(details) : null,
    createdAt: Date.now(),
  });
}

export async function getRecentAuditLogs(limit = 12): Promise<AuditLogRow[]> {
  const db = getDb();
  return db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
}
