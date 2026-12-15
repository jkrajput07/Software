import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDatabaseHandle } from "./database";
import {
  clearAllInMemoryKeys,
  completeVaultSetup,
  countRemainingRecoveryCodes,
  initVaultSetup,
  lockSessionByToken,
  loginWithMasterPassword,
  validateSessionByToken,
  verifyMfaAndActivate,
} from "@/lib/session";
import { generateTotpCode } from "@/lib/totp";

describe("MFA Login System, Offline Recovery Codes & Auto-Lock", () => {
  let tempDir: string;
  const originalDbPath = process.env.DATABASE_PATH;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "opsvault-auth-"));
    process.env.DATABASE_PATH = path.join(tempDir, "vault.db");
    resetDatabaseHandle();
    clearAllInMemoryKeys();
  });

  afterEach(() => {
    clearAllInMemoryKeys();
    resetDatabaseHandle();
    if (originalDbPath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = originalDbPath;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("completes setup, enforces Master Password + TOTP + Recovery Codes, and auto-locks on idle", async () => {
    const masterPassword = "Vault-Master-Passphrase#2026!";

    // 1. Fresh DB is uninitialized
    const initial = await validateSessionByToken(null);
    expect(initial.state).toBe("uninitialized");

    // 2. Step 1 setup initializes encrypted vault & local QR TOTP
    const setupInit = await initVaultSetup({
      masterPassword,
      workspaceName: "Acme Ops Control",
      autoLockMinutes: 5,
    });
    expect(setupInit.totp.qrDataUrl.startsWith("data:image/png;base64,")).toBe(true);

    // 3. Step 2 setup verifies TOTP & generates 10 offline recovery codes
    const t0 = 1_760_000_010_000;
    const setupCode = generateTotpCode(setupInit.totp.secretBase32, t0);
    const setupDone = await completeVaultSetup({
      sessionToken: setupInit.sessionToken,
      totpCode: setupCode,
      nowMs: t0,
    });
    expect(setupDone.ok).toBe(true);
    if (!setupDone.ok) throw new Error("Setup failed");
    expect(setupDone.recoveryCodes).toHaveLength(10);

    // Active session after setup
    const activeAfterSetup = await validateSessionByToken(setupInit.sessionToken, {
      touchActivity: false,
      nowMs: t0 + 1000,
    });
    expect(activeAfterSetup.state).toBe("active");

    // 4. Manual lock wipes DEK & transitions session to locked
    await lockSessionByToken(setupInit.sessionToken, "manual_lock");
    const lockedCheck = await validateSessionByToken(setupInit.sessionToken, {
      nowMs: t0 + 2000,
    });
    expect(lockedCheck.state).toBe("locked");

    // 5. Wrong Master Password rejected
    const badLogin = await loginWithMasterPassword({
      masterPassword: "Wrong-Password-123456",
      nowMs: t0 + 3000,
    });
    expect(badLogin.ok).toBe(false);

    // 6. Valid Master Password enters pending_mfa
    const login1 = await loginWithMasterPassword({
      masterPassword,
      nowMs: t0 + 30_000,
    });
    expect(login1.ok).toBe(true);
    if (!login1.ok) throw new Error("Login 1 failed");

    // Replaying setup TOTP code from t0 fails; next window succeeds
    const replayAttempt = await verifyMfaAndActivate({
      sessionToken: login1.sessionToken,
      method: "totp",
      code: setupCode,
      nowMs: t0 + 5_000,
    });
    expect(replayAttempt.ok).toBe(false);

    const t1 = t0 + 35_000;
    const loginTotp = generateTotpCode(setupInit.totp.secretBase32, t1);
    const mfaOk = await verifyMfaAndActivate({
      sessionToken: login1.sessionToken,
      method: "totp",
      code: loginTotp,
      nowMs: t1,
    });
    expect(mfaOk.ok).toBe(true);

    // 7. Server-side auto-lock after 5 minutes of inactivity
    const beforeTimeout = await validateSessionByToken(login1.sessionToken, {
      touchActivity: false,
      nowMs: t1 + 4 * 60 * 1000,
    });
    expect(beforeTimeout.state).toBe("active");

    const afterTimeout = await validateSessionByToken(login1.sessionToken, {
      touchActivity: false,
      nowMs: t1 + 5 * 60 * 1000 + 1000,
    });
    expect(afterTimeout.state).toBe("locked");
    if (afterTimeout.state === "locked") {
      expect(afterTimeout.reason).toBe("inactivity_timeout");
    }

    // 8. Unlock using an offline single-use backup recovery code
    const login2 = await loginWithMasterPassword({
      masterPassword,
      nowMs: t1 + 6 * 60 * 1000,
    });
    expect(login2.ok).toBe(true);
    if (!login2.ok) throw new Error("Login 2 failed");

    const codeToUse = setupDone.recoveryCodes[0];
    const recoveryOk = await verifyMfaAndActivate({
      sessionToken: login2.sessionToken,
      method: "recovery",
      code: codeToUse,
      nowMs: t1 + 6 * 60 * 1000 + 1000,
    });
    expect(recoveryOk.ok).toBe(true);
    if (recoveryOk.ok) {
      expect(recoveryOk.usedRecoveryCode).toBe(true);
      expect(recoveryOk.remainingRecoveryCodes).toBe(9);
    }
    expect(await countRemainingRecoveryCodes()).toBe(9);

    // Reusing the same recovery code must fail
    const login3 = await loginWithMasterPassword({
      masterPassword,
      nowMs: t1 + 7 * 60 * 1000,
    });
    if (!login3.ok) throw new Error("Login 3 failed");
    const recoveryReplay = await verifyMfaAndActivate({
      sessionToken: login3.sessionToken,
      method: "recovery",
      code: codeToUse,
      nowMs: t1 + 7 * 60 * 1000 + 1000,
    });
    expect(recoveryReplay.ok).toBe(false);
  });
});
