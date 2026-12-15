import crypto from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, isNull } from "drizzle-orm";
import { atomic, getDb } from "@/db";
import {
  recoveryCodes,
  sessions,
  vaultConfig,
  type VaultConfigRow,
} from "@/db/schema";
import {
  DEFAULT_KDF_PARAMS,
  deriveMasterKey,
  deriveSubkeys,
  generateDek,
  generateRecoveryCodes,
  generateSalt,
  generateSessionToken,
  hashRecoveryCode,
  sha256Hex,
  unwrapDek,
  verifyMasterPassword,
  wrapDek,
  zeroBuffer,
  type KdfParams,
} from "./crypto";
import { generateTotpSetup, verifyTotpCode, type TotpSetupPayload } from "./totp";
import { decryptField, encryptField } from "./vault-helpers";
import { recordAuditEvent } from "./audit";

export const SESSION_COOKIE_NAME = process.env.NODE_ENV === "production" ? "opsvault_local_session" : "opsvault_session";
export const ALLOWED_AUTO_LOCK_MINUTES = [5, 15, 30, 60] as const;

const ABSOLUTE_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const PENDING_MFA_TTL_MS = 5 * 60 * 1000; // 5 minutes
const ACTIVITY_WRITE_THROTTLE_MS = 15 * 1000; // avoid excessive writes on rapid requests
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 60 * 1000; // 1 minute cooldown after 5 consecutive failures

interface DekEntry {
  expiry?: NodeJS.Timeout;
  dek: Buffer;
}

interface RateLimitState {
  failures: number;
  lockedUntil: number;
}

const globalForVault = globalThis as unknown as {
  __opsvaultDekStore?: Map<string, DekEntry>;
  __opsvaultRateLimit?: RateLimitState;
};

function getDekStore(): Map<string, DekEntry> {
  if (!globalForVault.__opsvaultDekStore) {
    globalForVault.__opsvaultDekStore = new Map();
  }
  return globalForVault.__opsvaultDekStore;
}

function getRateLimitState(): RateLimitState {
  if (!globalForVault.__opsvaultRateLimit) {
    globalForVault.__opsvaultRateLimit = { failures: 0, lockedUntil: 0 };
  }
  return globalForVault.__opsvaultRateLimit;
}

export function clearAllInMemoryKeys(): void {
  const store = getDekStore();
  for (const entry of store.values()) {
    clearTimeout(entry.expiry);
    zeroBuffer(entry.dek);
  }
  store.clear();
  globalForVault.__opsvaultRateLimit = { failures: 0, lockedUntil: 0 };
}

function storeSessionDek(sessionId: string, dek: Buffer): void {
  const store = getDekStore();
  const existing = store.get(sessionId);
  if (existing) {
    clearTimeout(existing.expiry);
    zeroBuffer(existing.dek);
  }
  store.set(sessionId, { dek: Buffer.from(dek) });
}

function purgeSessionDek(sessionId: string): void {
  const store = getDekStore();
  const existing = store.get(sessionId);
  if (existing) {
    clearTimeout(existing.expiry);
    zeroBuffer(existing.dek);
    store.delete(sessionId);
  }
}

function expireKeyAfter(sessionId: string, ms: number) {
  const entry = getDekStore().get(sessionId);
  if (!entry) return;
  clearTimeout(entry.expiry);
  entry.expiry = setTimeout(() => purgeSessionDek(sessionId), Math.max(1, ms));
  entry.expiry.unref();
}

function getSessionDek(sessionId: string): Buffer | null {
  return getDekStore().get(sessionId)?.dek ?? null;
}

function checkRateLimit(): { blocked: boolean; retryAfterSec?: number } {
  const state = getRateLimitState();
  const now = Date.now();
  if (state.lockedUntil > now) {
    return {
      blocked: true,
      retryAfterSec: Math.ceil((state.lockedUntil - now) / 1000),
    };
  }
  return { blocked: false };
}

function recordAuthFailure(): void {
  const state = getRateLimitState();
  state.failures += 1;
  if (state.failures >= MAX_FAILED_ATTEMPTS) {
    state.lockedUntil = Date.now() + LOCKOUT_WINDOW_MS;
    state.failures = 0;
  }
}

function resetAuthFailures(): void {
  const state = getRateLimitState();
  state.failures = 0;
  state.lockedUntil = 0;
}

export async function getVaultConfig(): Promise<VaultConfigRow | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(vaultConfig)
    .where(eq(vaultConfig.id, 1))
    .limit(1);
  return rows[0] ?? null;
}

export async function countRemainingRecoveryCodes(): Promise<number> {
  const db = getDb();
  const unused = await db
    .select({ id: recoveryCodes.id })
    .from(recoveryCodes)
    .where(isNull(recoveryCodes.usedAt));
  return unused.length;
}

function parseKdfParams(raw: string): KdfParams {
  try {
    return JSON.parse(raw) as KdfParams;
  } catch {
    return DEFAULT_KDF_PARAMS;
  }
}

export interface ActiveSessionContext {
  sessionId: string;
  dek: Buffer;
  vault: VaultConfigRow;
  lastActivityAt: number;
  expiresAt: number;
  idleRemainingMs: number;
}

export type SessionValidationResult =
  | { state: "uninitialized" }
  | { state: "unauthenticated"; vault: VaultConfigRow }
  | { state: "pending_mfa"; sessionId: string; vault: VaultConfigRow }
  | { state: "locked"; vault: VaultConfigRow; reason: string }
  | { state: "active"; context: ActiveSessionContext };

export async function validateSessionByToken(
  token: string | undefined | null,
  options: { touchActivity?: boolean; nowMs?: number } = {},
): Promise<SessionValidationResult> {
  const vault = await getVaultConfig();
  if (!vault || !vault.setupCompleted) {
    return { state: "uninitialized" };
  }

  if (!token) {
    return { state: "unauthenticated", vault };
  }

  const db = getDb();
  const now = options.nowMs ?? Date.now();
  const tokenHash = sha256Hex(token);
  const found = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);

  const session = found[0];
  if (!session) {
    return { state: "unauthenticated", vault };
  }

  if (session.status === "revoked") {
    purgeSessionDek(session.id);
    return { state: "unauthenticated", vault };
  }

  if (session.status === "locked") {
    purgeSessionDek(session.id);
    return { state: "locked", vault, reason: "session_locked" };
  }

  const dek = getSessionDek(session.id);
  if (!dek) {
    await db
      .update(sessions)
      .set({ status: "locked", lockedAt: now })
      .where(eq(sessions.id, session.id));
    return { state: "locked", vault, reason: "vault_key_cleared" };
  }

  if (now > session.expiresAt) {
    await lockSessionById(session.id, "session_expired");
    return { state: "locked", vault, reason: "session_expired" };
  }

  if (session.status === "pending_mfa") {
    return { state: "pending_mfa", sessionId: session.id, vault };
  }

  const idleLimitMs = vault.autoLockMinutes * 60 * 1000;
  const idleElapsedMs = now - session.lastActivityAt;
  if (idleElapsedMs > idleLimitMs) {
    await lockSessionById(session.id, "inactivity_timeout");
    return { state: "locked", vault, reason: "inactivity_timeout" };
  }

  let effectiveLastActivity = session.lastActivityAt;
  if (
    options.touchActivity !== false &&
    now - session.lastActivityAt >= ACTIVITY_WRITE_THROTTLE_MS
  ) {
    effectiveLastActivity = now;
    await db
      .update(sessions)
      .set({ lastActivityAt: now })
      .where(eq(sessions.id, session.id));
  }

  expireKeyAfter(session.id, Math.min(session.expiresAt, effectiveLastActivity + idleLimitMs) - now);
  return {
    state: "active",
    context: {
      sessionId: session.id,
      dek,
      vault,
      lastActivityAt: effectiveLastActivity,
      expiresAt: session.expiresAt,
      idleRemainingMs: Math.max(0, idleLimitMs - (now - effectiveLastActivity)),
    },
  };
}

export async function initVaultSetup(params: {
  masterPassword: string;
  workspaceName: string;
  autoLockMinutes: number;
  userAgent?: string | null;
}): Promise<{
  sessionToken: string;
  sessionId: string;
  totp: TotpSetupPayload;
}> {
  const existing = await getVaultConfig();
  if (existing && existing.setupCompleted) {
    throw new Error("Vault is already initialized");
  }

  const now = Date.now();
  const salt = generateSalt(32);
  const saltB64 = salt.toString("base64");
  const masterKey = deriveMasterKey(params.masterPassword, salt, DEFAULT_KDF_PARAMS);
  const { authVerifier, kek } = deriveSubkeys(masterKey);
  zeroBuffer(masterKey);

  const dek = generateDek();
  const wrappedDek = wrapDek(dek, kek);
  zeroBuffer(kek);

  const totp = await generateTotpSetup(params.workspaceName || "Operator");
  const totpSecretEnc = encryptField(
    totp.secretBase32,
    dek,
    "vault_config",
    1,
    "totpSecretEnc",
  );
  if (!totpSecretEnc) {
    zeroBuffer(dek);
    throw new Error("Failed to encrypt TOTP secret");
  }

  const db = getDb();

  const sessionId = crypto.randomUUID();
  const sessionToken = generateSessionToken();
  await atomic([
    // Clear any incomplete previous setup attempts
    db.delete(recoveryCodes),
    db.delete(sessions),
    db.delete(vaultConfig).where(eq(vaultConfig.setupCompleted, false)),

    db.insert(vaultConfig).values({
      id: 1,
      workspaceName: params.workspaceName.trim() || "Eagle Eye",
      passwordHash: authVerifier,
      kdfSalt: saltB64,
      kdfParams: JSON.stringify(DEFAULT_KDF_PARAMS),
      wrappedDek,
      totpSecretEnc,
      totpEnabled: false,
      totpVerifiedAt: null,
      lastTotpStep: null,
      autoLockMinutes: params.autoLockMinutes,
      setupCompleted: false,
      createdAt: now,
      updatedAt: now,
    }),

    db.insert(sessions).values({
      id: sessionId,
      tokenHash: sha256Hex(sessionToken),
      status: "pending_mfa",
      lastActivityAt: now,
      expiresAt: now + PENDING_MFA_TTL_MS * 3, // 15 min window during initial setup
      lockedAt: null,
      userAgent: params.userAgent ?? null,
      createdAt: now,
    }),

  ]);
  storeSessionDek(sessionId, dek);
  expireKeyAfter(sessionId, PENDING_MFA_TTL_MS * 3);
  zeroBuffer(dek);

  await recordAuditEvent("VAULT_SETUP_STARTED", {
    workspaceName: params.workspaceName.trim() || "Eagle Eye",
    autoLockMinutes: params.autoLockMinutes,
  });

  return { sessionToken, sessionId, totp };
}

export async function completeVaultSetup(params: {
  sessionToken: string;
  totpCode?: string;
  skipTotp?: boolean;
  nowMs?: number;
}): Promise<
  | { ok: true; recoveryCodes: string[]; workspaceName: string; autoLockMinutes: number }
  | { ok: false; error: string }
> {
  const vault = await getVaultConfig();
  if (!vault) {
    return { ok: false, error: "Setup has not been started. Restart Step 1." };
  }
  if (vault.setupCompleted) {
    return { ok: false, error: "Vault setup is already complete." };
  }

  const db = getDb();
  const now = params.nowMs ?? Date.now();
  const found = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, sha256Hex(params.sessionToken)))
    .limit(1);

  const session = found[0];
  if (!session || session.status !== "pending_mfa" || now > session.expiresAt) {
    return { ok: false, error: "Setup session expired. Please restart Step 1." };
  }

  const dek = getSessionDek(session.id);
  if (!dek) {
    return { ok: false, error: "Vault key not found in session. Please restart Step 1." };
  }

  let matchedStep: number | null = null;
  if (!params.skipTotp) {
    const secretBase32 = decryptField(
      vault.totpSecretEnc,
      dek,
      "vault_config",
      1,
      "totpSecretEnc",
    );
    if (!secretBase32) {
      return { ok: false, error: "Unable to decrypt TOTP configuration." };
    }

    const verification = verifyTotpCode(secretBase32, params.totpCode ?? "", null, now);
    if (!verification.valid) {
      await recordAuditEvent("MFA_FAILED", { stage: "setup" });
      return {
        ok: false,
        error: "Invalid 6-digit authenticator code. Check your device clock and try again.",
      };
    }
    matchedStep = verification.matchedStep ?? null;
  }

  const plainCodes = generateRecoveryCodes(10);
  await atomic([
    db.update(vaultConfig).set({
      totpEnabled: !params.skipTotp,
      totpVerifiedAt: params.skipTotp ? null : now,
      lastTotpStep: matchedStep,
      setupCompleted: true,
      updatedAt: now,
    }).where(and(eq(vaultConfig.id, 1), eq(vaultConfig.kdfSalt, vault.kdfSalt),
      eq(vaultConfig.setupCompleted, false))).returning({ id: vaultConfig.id }),
    db.delete(recoveryCodes),
    db.insert(recoveryCodes).values(plainCodes.map(code => ({
      id: crypto.randomUUID(),
      codeHash: hashRecoveryCode(code, vault.kdfSalt),
      usedAt: null,
      createdAt: now,
    }))),
    db.update(sessions).set({
      status: "active", lastActivityAt: now, expiresAt: now + ABSOLUTE_SESSION_TTL_MS,
    }).where(and(eq(sessions.id, session.id), eq(sessions.status, "pending_mfa")))
      .returning({ id: sessions.id }),
  ]);

  expireKeyAfter(session.id, vault.autoLockMinutes * 60_000);
  await recordAuditEvent("VAULT_INITIALIZED", {
    recoveryCodesIssued: plainCodes.length,
    cipher: "AES-256-GCM",
    kdf: "scrypt",
  });

  return {
    ok: true,
    recoveryCodes: plainCodes,
    workspaceName: vault.workspaceName,
    autoLockMinutes: vault.autoLockMinutes,
  };
}

export async function loginWithMasterPassword(params: {
  masterPassword: string;
  userAgent?: string | null;
  nowMs?: number;
}): Promise<
  | {
      ok: true;
      sessionToken: string;
      sessionId: string;
      workspaceName: string;
      requiresMfa: boolean;
    }
  | { ok: false; error: string; status: number }
> {
  const rateCheck = checkRateLimit();
  if (rateCheck.blocked) {
    return {
      ok: false,
      error: `Too many failed attempts. Try again in ${rateCheck.retryAfterSec}s.`,
      status: 429,
    };
  }

  const vault = await getVaultConfig();
  if (!vault || !vault.setupCompleted) {
    return { ok: false, error: "Vault has not been initialized yet.", status: 400 };
  }

  const kdfParams = parseKdfParams(vault.kdfParams);
  const verified = verifyMasterPassword(
    params.masterPassword,
    vault.kdfSalt,
    vault.passwordHash,
    kdfParams,
  );

  if (!verified.valid || !verified.kek) {
    recordAuthFailure();
    await recordAuditEvent("LOGIN_FAILED", { reason: "invalid_master_password" });
    return { ok: false, error: "Invalid Master Password.", status: 401 };
  }

  let dek: Buffer;
  try {
    dek = unwrapDek(vault.wrappedDek, verified.kek);
  } catch {
    zeroBuffer(verified.kek);
    recordAuthFailure();
    return { ok: false, error: "Failed to unwrap vault encryption key.", status: 500 };
  } finally {
    zeroBuffer(verified.kek);
  }

  const now = params.nowMs ?? Date.now();
  const db = getDb();
  const sessionId = crypto.randomUUID();
  const sessionToken = generateSessionToken();

  const requiresMfa = Boolean(vault.totpEnabled);

  await db.insert(sessions).values({
    id: sessionId,
    tokenHash: sha256Hex(sessionToken),
    status: requiresMfa ? "pending_mfa" : "active",
    lastActivityAt: now,
    expiresAt: now + (requiresMfa ? PENDING_MFA_TTL_MS : ABSOLUTE_SESSION_TTL_MS),
    lockedAt: null,
    userAgent: params.userAgent ?? null,
    createdAt: now,
  });

  storeSessionDek(sessionId, dek);
  zeroBuffer(dek);
  expireKeyAfter(sessionId, requiresMfa ? PENDING_MFA_TTL_MS : vault.autoLockMinutes * 60_000);
  if (!requiresMfa) resetAuthFailures();

  await recordAuditEvent("LOGIN_PASSWORD_OK", { sessionId });

  return {
    ok: true,
    sessionToken,
    sessionId,
    workspaceName: vault.workspaceName,
    requiresMfa,
  };
}

export async function verifyMfaAndActivate(params: {
  sessionToken: string;
  method: "totp" | "recovery";
  code: string;
  nowMs?: number;
}): Promise<
  | {
      ok: true;
      usedRecoveryCode: boolean;
      remainingRecoveryCodes: number;
      autoLockMinutes: number;
    }
  | { ok: false; error: string; status: number }
> {
  const rateCheck = checkRateLimit();
  if (rateCheck.blocked) {
    return {
      ok: false,
      error: `Too many failed attempts. Try again in ${rateCheck.retryAfterSec}s.`,
      status: 429,
    };
  }

  const now = params.nowMs ?? Date.now();
  const validation = await validateSessionByToken(params.sessionToken, {
    touchActivity: false,
    nowMs: now,
  });

  if (validation.state !== "pending_mfa") {
    return {
      ok: false,
      error: "MFA challenge expired. Please re-enter your Master Password.",
      status: 401,
    };
  }

  const { sessionId, vault } = validation;
  const dek = getSessionDek(sessionId);
  if (!dek) {
    return {
      ok: false,
      error: "Vault key unavailable. Please re-enter your Master Password.",
      status: 401,
    };
  }

  const db = getDb();

  if (params.method === "totp") {
    const secretBase32 = decryptField(
      vault.totpSecretEnc,
      dek,
      "vault_config",
      1,
      "totpSecretEnc",
    );
    if (!secretBase32) {
      return { ok: false, error: "TOTP secret could not be decrypted.", status: 500 };
    }

    const check = verifyTotpCode(
      secretBase32,
      params.code,
      vault.lastTotpStep,
      now,
    );
    if (!check.valid) {
      recordAuthFailure();
      await recordAuditEvent("MFA_FAILED", {
        method: "totp",
        replayed: Boolean(check.replayed),
      });
      return {
        ok: false,
        error: check.replayed
          ? "That TOTP code was already used. Wait for the next 30-second code."
          : "Invalid 6-digit authenticator code.",
        status: 401,
      };
    }

    await atomic([
      db.update(vaultConfig).set({ lastTotpStep: check.matchedStep ?? null, updatedAt: now })
        .where(and(eq(vaultConfig.id, 1), vault.lastTotpStep === null
          ? isNull(vaultConfig.lastTotpStep) : eq(vaultConfig.lastTotpStep, vault.lastTotpStep)))
        .returning({ id: vaultConfig.id }),
      db.update(sessions).set({
        status: "active", lastActivityAt: now, expiresAt: now + ABSOLUTE_SESSION_TTL_MS,
      }).where(and(eq(sessions.id, sessionId), eq(sessions.status, "pending_mfa")))
        .returning({ id: sessions.id }),
    ]);

    expireKeyAfter(sessionId, vault.autoLockMinutes * 60_000);
    resetAuthFailures();
    await recordAuditEvent("MFA_VERIFIED", { method: "totp" });

    const remainingRecoveryCodes = await countRemainingRecoveryCodes();
    return {
      ok: true,
      usedRecoveryCode: false,
      remainingRecoveryCodes,
      autoLockMinutes: vault.autoLockMinutes,
    };
  }

  // Offline Backup Recovery Code path
  const candidateHash = hashRecoveryCode(params.code, vault.kdfSalt);
  const matched = await db
    .select()
    .from(recoveryCodes)
    .where(
      and(
        eq(recoveryCodes.codeHash, candidateHash),
        isNull(recoveryCodes.usedAt),
      ),
    )
    .limit(1);

  const recoveryRow = matched[0];
  if (!recoveryRow) {
    recordAuthFailure();
    await recordAuditEvent("MFA_FAILED", { method: "recovery" });
    return {
      ok: false,
      error: "Invalid or already-used recovery code.",
      status: 401,
    };
  }

  await atomic([
    db.update(recoveryCodes).set({ usedAt: now })
      .where(and(eq(recoveryCodes.id, recoveryRow.id), isNull(recoveryCodes.usedAt)))
      .returning({ id: recoveryCodes.id }),
    db.update(sessions).set({
      status: "active", lastActivityAt: now, expiresAt: now + ABSOLUTE_SESSION_TTL_MS,
    }).where(and(eq(sessions.id, sessionId), eq(sessions.status, "pending_mfa")))
      .returning({ id: sessions.id }),
  ]);

  expireKeyAfter(sessionId, vault.autoLockMinutes * 60_000);
  resetAuthFailures();
  const remainingRecoveryCodes = await countRemainingRecoveryCodes();
  await recordAuditEvent("RECOVERY_CODE_USED", { remainingRecoveryCodes });

  return {
    ok: true,
    usedRecoveryCode: true,
    remainingRecoveryCodes,
    autoLockMinutes: vault.autoLockMinutes,
  };
}

export async function lockSessionById(
  sessionId: string,
  reason = "manual_lock",
): Promise<void> {
  purgeSessionDek(sessionId);
  const db = getDb();
  const now = Date.now();
  await db
    .update(sessions)
    .set({ status: "locked", lockedAt: now })
    .where(eq(sessions.id, sessionId));
  await recordAuditEvent("SESSION_LOCKED", { reason });
}

export async function lockSessionByToken(
  token: string | undefined | null,
  reason = "manual_lock",
): Promise<void> {
  if (!token) return;
  const db = getDb();
  const found = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(eq(sessions.tokenHash, sha256Hex(token)))
    .limit(1);
  if (found[0]) {
    await lockSessionById(found[0].id, reason);
  }
}

export async function revokeSessionByToken(
  token: string | undefined | null,
): Promise<void> {
  if (!token) return;
  const db = getDb();
  const found = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(eq(sessions.tokenHash, sha256Hex(token)))
    .limit(1);
  if (found[0]) {
    purgeSessionDek(found[0].id);
    await db
      .update(sessions)
      .set({ status: "revoked" })
      .where(eq(sessions.id, found[0].id));
    await recordAuditEvent("SESSION_LOGOUT", { sessionId: found[0].id });
  }
}

export async function updateVaultSettings(params: {
  autoLockMinutes?: number;
  workspaceName?: string;
}): Promise<VaultConfigRow> {
  const db = getDb();
  const now = Date.now();
  const updates: Partial<typeof vaultConfig.$inferInsert> = { updatedAt: now };

  if (params.autoLockMinutes !== undefined) {
    updates.autoLockMinutes = params.autoLockMinutes;
  }
  if (params.workspaceName !== undefined && params.workspaceName.trim()) {
    updates.workspaceName = params.workspaceName.trim();
  }

  await db.update(vaultConfig).set(updates).where(eq(vaultConfig.id, 1));
  await recordAuditEvent("SETTINGS_UPDATED", {
    autoLockMinutes: updates.autoLockMinutes,
    workspaceName: updates.workspaceName,
  });

  const updated = await getVaultConfig();
  if (!updated) {
    throw new Error("Vault config missing after update");
  }
  return updated;
}

export async function changeMasterPassword(params: {
  currentPassword: string;
  newPassword: string;
  totpCode: string;
  nowMs?: number;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const rateCheck = checkRateLimit();
  if (rateCheck.blocked) {
    return {
      ok: false,
      error: `Too many failed attempts. Try again in ${rateCheck.retryAfterSec ?? 60}s.`,
      status: 429,
    };
  }

  if (params.newPassword.length < 10) {
    return {
      ok: false,
      error: "New Master Password must be at least 10 characters.",
      status: 400,
    };
  }

  const vault = await getVaultConfig();
  if (!vault || !vault.setupCompleted) {
    return { ok: false, error: "Vault is not initialized.", status: 400 };
  }
  if (!vault.totpEnabled) {
    return {
      ok: false,
      error: "2FA must be enabled to change the Master Password.",
      status: 400,
    };
  }

  const kdfParams = parseKdfParams(vault.kdfParams);
  const verified = verifyMasterPassword(
    params.currentPassword,
    vault.kdfSalt,
    vault.passwordHash,
    kdfParams,
  );
  if (!verified.valid || !verified.kek) {
    recordAuthFailure();
    await recordAuditEvent("LOGIN_FAILED", { reason: "password_change_invalid_current" });
    return { ok: false, error: "Current Master Password is incorrect.", status: 401 };
  }

  let dek: Buffer;
  try {
    dek = unwrapDek(vault.wrappedDek, verified.kek);
  } catch {
    recordAuthFailure();
    return { ok: false, error: "Failed to unwrap vault encryption key.", status: 500 };
  } finally {
    zeroBuffer(verified.kek);
  }

  const now = params.nowMs ?? Date.now();
  try {
    const secretBase32 = decryptField(
      vault.totpSecretEnc,
      dek,
      "vault_config",
      1,
      "totpSecretEnc",
    );
    if (!secretBase32) {
      return { ok: false, error: "2FA secret could not be verified.", status: 500 };
    }

    const totpCheck = verifyTotpCode(
      secretBase32,
      params.totpCode,
      vault.lastTotpStep,
      now,
    );
    if (!totpCheck.valid) {
      recordAuthFailure();
      await recordAuditEvent("MFA_FAILED", {
        method: "totp",
        context: "password_change",
        replayed: Boolean(totpCheck.replayed),
      });
      return {
        ok: false,
        error: totpCheck.replayed
          ? "That 2FA code was already used. Wait for the next 30-second code."
          : "Invalid 6-digit 2FA authenticator code.",
        status: 401,
      };
    }

    // Preserve vault.kdfSalt so existing HMAC-SHA256 recovery codes remain valid.
    const existingSalt = Buffer.from(vault.kdfSalt, "base64");
    const newMasterKey = deriveMasterKey(params.newPassword, existingSalt, DEFAULT_KDF_PARAMS);
    const { authVerifier, kek: newKek } = deriveSubkeys(newMasterKey);
    let newWrappedDek: string;
    try {
      newWrappedDek = wrapDek(dek, newKek);
    } finally {
      zeroBuffer(newMasterKey);
      zeroBuffer(newKek);
    }

    const db = getDb();
    await atomic([
      db
        .update(vaultConfig)
        .set({
          passwordHash: authVerifier,
          kdfSalt: vault.kdfSalt,
          kdfParams: JSON.stringify(DEFAULT_KDF_PARAMS),
          wrappedDek: newWrappedDek,
          totpEnabled: true,
          lastTotpStep: totpCheck.matchedStep ?? null,
          updatedAt: now,
        })
        .where(
          and(
            eq(vaultConfig.id, 1),
            vault.lastTotpStep === null
              ? isNull(vaultConfig.lastTotpStep)
              : eq(vaultConfig.lastTotpStep, vault.lastTotpStep),
          ),
        )
        .returning({ id: vaultConfig.id }),
    ]);

    resetAuthFailures();
    await recordAuditEvent("SETTINGS_UPDATED", {
      action: "master_password_changed",
      mfaVerified: true,
    });
    return { ok: true };
  } finally {
    zeroBuffer(dek);
  }
}

// Next.js Request Cookie Helpers

export async function getSessionCookieToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value;
}

export async function setSessionCookie(token: string, maxAgeSec = 43200): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.OPSVAULT_HTTPS === "true",
    path: "/",
    maxAge: maxAgeSec,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.OPSVAULT_HTTPS === "true",
    path: "/",
    maxAge: 0,
  });
}

export async function getCurrentSessionState(
  touchActivity = true,
): Promise<SessionValidationResult> {
  const token = await getSessionCookieToken();
  return validateSessionByToken(token, { touchActivity });
}
