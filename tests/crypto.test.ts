import { describe, expect, it } from "vitest";
import {
  decryptSecret,
  deriveMasterKey,
  deriveSubkeys,
  encryptSecret,
  generateDek,
  generateRecoveryCodes,
  generateSalt,
  hashRecoveryCode,
  isEncryptedEnvelope,
  normalizeRecoveryCode,
  unwrapDek,
  verifyMasterPassword,
  wrapDek,
} from "@/lib/crypto";

describe("AES-256-GCM Vault Cryptography", () => {
  it("derives master subkeys and verifies master password in constant time", () => {
    const salt = generateSalt(32);
    const saltB64 = salt.toString("base64");
    const mk = deriveMasterKey("Enterprise-Vault-Pass#2026!", salt);
    const { authVerifier, kek } = deriveSubkeys(mk);

    const ok = verifyMasterPassword(
      "Enterprise-Vault-Pass#2026!",
      saltB64,
      authVerifier,
    );
    expect(ok.valid).toBe(true);
    expect(ok.kek).toBeInstanceOf(Buffer);
    expect(ok.kek?.equals(kek)).toBe(true);

    const bad = verifyMasterPassword(
      "Wrong-Master-Pass#2026!",
      saltB64,
      authVerifier,
    );
    expect(bad.valid).toBe(false);
    expect(bad.kek).toBeUndefined();
  });

  it("wraps and unwraps 256-bit DEK with KEK and rejects wrong KEK", () => {
    const dek = generateDek();
    const kek1 = generateDek();
    const kek2 = generateDek();

    const wrapped = wrapDek(dek, kek1);
    expect(isEncryptedEnvelope(wrapped)).toBe(true);

    const unwrapped = unwrapDek(wrapped, kek1);
    expect(unwrapped.equals(dek)).toBe(true);

    expect(() => unwrapDek(wrapped, kek2)).toThrow();
  });

  it("encrypts/decrypts secrets with unique IVs and detects tampering or AAD mismatch", () => {
    const dek = generateDek();
    const aad = "passwords:item-1:secretEnc";
    const secret = "s3cr3t-Pr0d-DB-Passw0rd!@#";

    const enc1 = encryptSecret(secret, dek, aad);
    const enc2 = encryptSecret(secret, dek, aad);

    expect(enc1).not.toBe(enc2); // fresh 96-bit IV every time
    expect(isEncryptedEnvelope(enc1)).toBe(true);
    expect(enc1).not.toContain(secret);
    expect(decryptSecret(enc1, dek, aad)).toBe(secret);
    expect(decryptSecret(enc2, dek, aad)).toBe(secret);

    // Tampered ciphertext must throw GCM auth error
    const parts = enc1.split(":");
    const badCipher = Buffer.from(parts[3], "base64");
    badCipher[0] ^= 0xff;
    parts[3] = badCipher.toString("base64");
    expect(() => decryptSecret(parts.join(":"), dek, aad)).toThrow();

    // Swapped AAD (cross-row substitution attack) must throw
    expect(() =>
      decryptSecret(enc1, dek, "passwords:item-2:secretEnc"),
    ).toThrow();
  });

  it("generates unique offline backup recovery codes and hashes normalized inputs", () => {
    const codes = generateRecoveryCodes(10);
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);

    for (const code of codes) {
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    }

    const saltB64 = generateSalt(32).toString("base64");
    const sample = codes[0];
    expect(normalizeRecoveryCode(`  ${sample.toLowerCase()} `)).toBe(
      sample.replace(/-/g, ""),
    );
    expect(hashRecoveryCode(sample, saltB64)).toBe(
      hashRecoveryCode(sample.toLowerCase().replace(/-/g, " "), saltB64),
    );
  });
});
