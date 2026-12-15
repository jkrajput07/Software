import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import { pingHttp, pingTcp } from "@/lib/health-ping";
import {
  changeMasterPassword,
  clearAllInMemoryKeys,
  completeVaultSetup,
  initVaultSetup,
  loginWithMasterPassword,
  updateVaultSettings,
  validateSessionByToken,
  verifyMfaAndActivate,
} from "@/lib/session";
import { generateTotpCode } from "@/lib/totp";
import { createPassword, getPasswordById } from "@/lib/password-service";
import { resetDatabaseHandle } from "./database";

describe("Audit Security & Production Readiness Regression Suite", () => {
  let tempDir: string;
  const originalDbPath = process.env.DATABASE_PATH;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "opsvault-audit-"));
    process.env.DATABASE_PATH = path.join(tempDir, "vault.db");
    resetDatabaseHandle();
    clearAllInMemoryKeys();
  });

  afterEach(() => {
    clearAllInMemoryKeys();
    resetDatabaseHandle();
    if (originalDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = originalDbPath;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("blocks SSRF targets (cloud metadata, loopback, RFC1918, non-http) in health-ping", async () => {
    const metadata = await pingHttp("http://169.254.169.254/latest/meta-data/");
    expect(metadata.online).toBe(false);
    expect(metadata.label).toBe("Blocked");

    const loopback = await pingHttp("http://127.0.0.1:55438/");
    expect(loopback.online).toBe(false);
    expect(loopback.label).toBe("Blocked");

    const localhost = await pingHttp("http://localhost:3000/");
    expect(localhost.online).toBe(false);
    expect(localhost.label).toBe("Blocked");

    const rfc1918 = await pingTcp("10.0.0.1", 80);
    expect(rfc1918.online).toBe(false);
    expect(rfc1918.label).toBe("Blocked");

    const ipv6Loopback = await pingTcp("::1", 80);
    expect(ipv6Loopback.online).toBe(false);
    expect(ipv6Loopback.label).toBe("Blocked");

    const fileProto = await pingHttp("file:///etc/passwd");
    expect(fileProto.online).toBe(false);
    expect(fileProto.label).toBe("Blocked");
  });

  it("enforces host/origin/CSRF rules in middleware for both local and cloud modes", () => {
    const origHttps = process.env.OPSVAULT_HTTPS;
    try {
      delete process.env.OPSVAULT_HTTPS;

      const localReq = new NextRequest("http://127.0.0.1:3100/api/auth/status", {
        headers: { host: "127.0.0.1:3100" },
      });
      expect(middleware(localReq).status).toBe(200);

      const foreignLocalReq = new NextRequest("https://evil.example/api/auth/status", {
        headers: { host: "evil.example" },
      });
      expect(middleware(foreignLocalReq).status).toBe(403);

      process.env.OPSVAULT_HTTPS = "true";
      const cloudReq = new NextRequest("https://eagle-eye-vault.onrender.com/api/auth/status", {
        headers: {
          host: "eagle-eye-vault.onrender.com",
          origin: "https://eagle-eye-vault.onrender.com",
        },
      });
      expect(middleware(cloudReq).status).toBe(200);

      const csrfReq = new NextRequest("https://eagle-eye-vault.onrender.com/api/auth/lock", {
        method: "POST",
        headers: {
          host: "eagle-eye-vault.onrender.com",
          origin: "https://attacker.example",
          "sec-fetch-site": "cross-site",
        },
      });
      expect(middleware(csrfReq).status).toBe(403);
    } finally {
      if (origHttps === undefined) delete process.env.OPSVAULT_HTTPS;
      else process.env.OPSVAULT_HTTPS = origHttps;
    }
  });

  it("preserves encrypted records and recovery codes across master password change", async () => {
    const t0 = 1_750_000_000_000;
    const init = await initVaultSetup({
      masterPassword: "Initial-Audit-Password-2026!",
      workspaceName: "Audit Vault",
      autoLockMinutes: 15,
    });

    const setupTotp = generateTotpCode(init.totp.secretBase32, t0);
    const done = await completeVaultSetup({
      sessionToken: init.sessionToken,
      totpCode: setupTotp,
      nowMs: t0,
    });
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.recoveryCodes).toHaveLength(10);

    const active = await validateSessionByToken(init.sessionToken, { nowMs: t0 + 1000 });
    expect(active.state).toBe("active");
    if (active.state !== "active") return;

    const created = await createPassword(
      {
        title: "Audit Synthetic Credential",
        category: "login",
        url: "https://audit.example.com",
        username: "synthetic-admin",
        secret: "Synthetic-Secret-Value-99!",
        totpSeed: "",
        notes: "Audit synthetic note",
        favorite: false,
      },
      active.context.dek,
    );

    // Change master password at next TOTP step (+60s)
    const t1 = t0 + 60_000;
    const changeTotp = generateTotpCode(init.totp.secretBase32, t1);
    const changed = await changeMasterPassword({
      currentPassword: "Initial-Audit-Password-2026!",
      newPassword: "Rotated-Audit-Password-2026!",
      totpCode: changeTotp,
      nowMs: t1,
    });
    expect(changed.ok).toBe(true);

    // Old password must fail
    const oldLogin = await loginWithMasterPassword({
      masterPassword: "Initial-Audit-Password-2026!",
      nowMs: t1 + 1000,
    });
    expect(oldLogin.ok).toBe(false);

    // New password + existing recovery code must succeed
    const newLogin = await loginWithMasterPassword({
      masterPassword: "Rotated-Audit-Password-2026!",
      nowMs: t1 + 2000,
    });
    expect(newLogin.ok).toBe(true);
    if (!newLogin.ok) return;

    const recovered = await verifyMfaAndActivate({
      sessionToken: newLogin.sessionToken,
      method: "recovery",
      code: done.recoveryCodes[0],
      nowMs: t1 + 3000,
    });
    expect(recovered.ok).toBe(true);

    // Encrypted record created before password change must still decrypt cleanly
    const postActive = await validateSessionByToken(newLogin.sessionToken, { nowMs: t1 + 4000 });
    expect(postActive.state).toBe("active");
    if (postActive.state !== "active") return;

    const fetched = await getPasswordById(created.id, postActive.context.dek);
    expect(fetched?.secret).toBe("Synthetic-Secret-Value-99!");
  });

  it("enforces rate limiting after 5 failed attempts and server-side auto-lock durations", async () => {
    const t0 = 1_750_001_000_000;
    const init = await initVaultSetup({
      masterPassword: "RateLimit-Audit-Password-2026!",
      workspaceName: "RateLimit Vault",
      autoLockMinutes: 5,
    });
    const done = await completeVaultSetup({
      sessionToken: init.sessionToken,
      totpCode: generateTotpCode(init.totp.secretBase32, t0),
      nowMs: t0,
    });
    expect(done.ok).toBe(true);

    // Test server-side auto-lock for 5, 15, 30, 60 minutes
    for (const mins of [5, 15, 30, 60] as const) {
      await updateVaultSettings({ autoLockMinutes: mins });
      const stillValid = await validateSessionByToken(init.sessionToken, {
        touchActivity: false,
        nowMs: t0 + mins * 60_000 - 1000,
      });
      expect(stillValid.state).toBe("active");
    }

    // Exceeding 60 min locks server-side
    const expired = await validateSessionByToken(init.sessionToken, {
      touchActivity: false,
      nowMs: t0 + 60 * 60_000 + 5000,
    });
    expect(expired.state).toBe("locked");

    // 5 consecutive failed logins trigger 429 cooldown
    for (let i = 0; i < 5; i++) {
      const fail = await loginWithMasterPassword({
        masterPassword: "Wrong-Password-Attempt",
      });
      expect(fail.ok).toBe(false);
      if (!fail.ok) expect(fail.status).toBe(401);
    }
    const blocked = await loginWithMasterPassword({
      masterPassword: "RateLimit-Audit-Password-2026!",
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.status).toBe(429);
  });
});
