import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDatabaseHandle, resetDatabaseHandle } from "./database";
import { sshVpnProfiles } from "@/db/schema";
import {
  createSshVpnProfile,
  deleteSshVpnProfile,
  getSshVpnProfileById,
} from "@/lib/ssh-vpn-service";
import {
  createLicense,
  deleteLicense,
  listLicenses,
} from "@/lib/license-service";
import {
  createHardwareAsset,
  deleteHardwareAsset,
  getHardwareAssetById,
} from "@/lib/hardware-service";
import {
  exportEncryptedBackup,
  restoreEncryptedBackup,
} from "@/lib/backup-service";

let tempDir: string;
let dbPath: string;
const dek = crypto.randomBytes(32);

beforeAll(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "opsvault-addon-c-"));
  dbPath = path.join(tempDir, "test.db");
  process.env.DATABASE_PATH = dbPath;
  resetDatabaseHandle();
});

afterAll(() => {
  resetDatabaseHandle();
  delete process.env.DATABASE_PATH;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("Addon Phase C — SSH/VPN, Licenses, Hardware & Encrypted Backup", () => {
  it("encrypts SSH private keys and VPN configs at rest", async () => {
    const created = await createSshVpnProfile(
      {
        name: "Prod Bastion",
        profileType: "ssh",
        host: "10.0.1.20",
        port: 2222,
        username: "opsadmin",
        authType: "key",
        privateKey: "-----BEGIN OPENSSH PRIVATE KEY-----\nSUPER_SECRET_KEY\n-----END OPENSSH PRIVATE KEY-----",
        tags: ["prod"],
      },
      dek,
    );

    const handle = getDatabaseHandle();
    const [raw] = await handle.db
      .select()
      .from(sshVpnProfiles)
      .where(eq(sshVpnProfiles.id, created.id));
    expect(raw.privateKeyEnc).not.toContain("SUPER_SECRET_KEY");

    const loaded = await getSshVpnProfileById(created.id, dek);
    expect(loaded?.privateKey).toContain("SUPER_SECRET_KEY");
    expect(loaded?.username).toBe("opsadmin");

    expect(await deleteSshVpnProfile(created.id)).toBe(true);
  });

  it("tracks licenses with renewal alerts and encrypted vendor billing", async () => {
    const soon = Date.now() + 10 * 24 * 60 * 60 * 1000;
    const lic = await createLicense(
      {
        name: "Cloudflare Pro",
        vendor: "Cloudflare",
        licenseKey: "CF-PRO-9999",
        seatsTotal: 5,
        seatsUsed: 3,
        costCents: 2500,
        billingCycle: "monthly",
        purchaseDate: "2026-01-01",
        expiresAt: soon,
        status: "active",
        paymentAccount: "Corp Visa *4242",
        vendorSupport: "support@cloudflare.com",
        tags: ["dns"],
      },
      dek,
    );

    expect(lic.renewalAlert).toBe("soon");
    expect(lic.paymentAccount).toBe("Corp Visa *4242");

    const listed = await listLicenses(dek);
    expect(listed.summary.expiringSoon).toBe(1);
    expect(listed.summary.annualSpendCents).toBe(30000);

    expect(await deleteLicense(lic.id)).toBe(true);
  });

  it("stores hardware assets with encrypted credentials and dynamic custom fields", async () => {
    const hw = await createHardwareAsset(
      {
        name: "Core NAS",
        assetType: "nas",
        status: "active",
        ipAddress: "192.168.1.50",
        location: "Rack A",
        username: "nasadmin",
        password: "NasSecret!2026",
        customFields: [{ key: "RAID", value: "RAID-6 (4x8TB)" }],
        tags: ["storage"],
      },
      dek,
    );

    const loaded = await getHardwareAssetById(hw.id, dek);
    expect(loaded?.password).toBe("NasSecret!2026");
    expect(loaded?.customFields).toEqual([{ key: "RAID", value: "RAID-6 (4x8TB)" }]);

    expect(await deleteHardwareAsset(hw.id)).toBe(true);
  });

  it.runIf(process.env.VAULT_PG_TEST === "1")("exports and restores AES-256 encrypted .enc database backups cleanly", async () => {
    const hw = await createHardwareAsset(
      {
        name: "Backup Test Router",
        assetType: "router",
        status: "active",
        ipAddress: "192.168.1.1",
        customFields: [],
        tags: [],
      },
      dek,
    );

    const encBackup = await exportEncryptedBackup(dek);
    expect(encBackup).toContain("opsvault-postgres-v2");
    expect(encBackup).not.toContain("Backup Test Router");

    // Delete the asset, then restore the backup and verify it returns
    await deleteHardwareAsset(hw.id);
    expect(await getHardwareAssetById(hw.id, dek)).toBeNull();

    await expect(restoreEncryptedBackup(encBackup, Buffer.alloc(32, 5))).rejects.toThrow();
    expect(await getHardwareAssetById(hw.id, dek)).toBeNull();
    const restored = await restoreEncryptedBackup(encBackup, dek);
    expect(restored.restoredBytes).toBeGreaterThan(0);

    const afterRestore = await getHardwareAssetById(hw.id, dek);
    expect(afterRestore?.name).toBe("Backup Test Router");
  });
});
