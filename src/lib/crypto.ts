import crypto from "node:crypto";

export interface KdfParams {
  algo: "scrypt";
  N: number;
  r: number;
  p: number;
  keyLen: number;
}

export const DEFAULT_KDF_PARAMS: KdfParams = {
  algo: "scrypt",
  N: 32768,
  r: 8,
  p: 1,
  keyLen: 32,
};

const ENVELOPE_VERSION = "v1";
const AES_ALGO = "aes-256-gcm";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const DEK_BYTES = 32;
const HKDF_SALT = Buffer.from("opsvault-control-center-hkdf-v1", "utf8");
const DEK_AAD = "vault:dek:v1";
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function zeroBuffer(buf: Buffer | null | undefined): void {
  if (buf && Buffer.isBuffer(buf)) {
    buf.fill(0);
  }
}

export function generateSalt(bytes = 32): Buffer {
  return crypto.randomBytes(bytes);
}

export function generateDek(): Buffer {
  return crypto.randomBytes(DEK_BYTES);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function deriveMasterKey(
  password: string,
  salt: Buffer,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Buffer {
  if (!password || password.length === 0) {
    throw new Error("Master password cannot be empty");
  }
  return crypto.scryptSync(password, salt, params.keyLen, {
    N: params.N,
    r: params.r,
    p: params.p,
    maxmem: 64 * 1024 * 1024,
  });
}

export function deriveSubkeys(masterKey: Buffer): {
  authVerifier: string;
  kek: Buffer;
} {
  const authRaw = crypto.hkdfSync(
    "sha256",
    masterKey,
    HKDF_SALT,
    Buffer.from("auth-verifier", "utf8"),
    32,
  );
  const kekRaw = crypto.hkdfSync(
    "sha256",
    masterKey,
    HKDF_SALT,
    Buffer.from("vault-kek", "utf8"),
    32,
  );

  return {
    authVerifier: Buffer.from(authRaw).toString("base64"),
    kek: Buffer.from(kekRaw),
  };
}

export function verifyMasterPassword(
  password: string,
  saltB64: string,
  storedVerifierB64: string,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): { valid: boolean; kek?: Buffer } {
  const salt = Buffer.from(saltB64, "base64");
  const masterKey = deriveMasterKey(password, salt, params);
  try {
    const { authVerifier, kek } = deriveSubkeys(masterKey);
    const computedBuf = Buffer.from(authVerifier, "base64");
    const storedBuf = Buffer.from(storedVerifierB64, "base64");

    if (
      computedBuf.length !== storedBuf.length ||
      !crypto.timingSafeEqual(computedBuf, storedBuf)
    ) {
      zeroBuffer(kek);
      return { valid: false };
    }

    return { valid: true, kek };
  } finally {
    zeroBuffer(masterKey);
  }
}

export function encryptSecret(
  plaintext: string,
  key: Buffer,
  aad?: string,
): string {
  if (!Buffer.isBuffer(key) || key.length !== DEK_BYTES) {
    throw new Error("Encryption key must be a 32-byte (256-bit) Buffer");
  }

  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(AES_ALGO, key, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });

  if (aad) {
    cipher.setAAD(Buffer.from(aad, "utf8"));
  }

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    ENVELOPE_VERSION,
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

export function decryptSecret(
  envelope: string,
  key: Buffer,
  aad?: string,
): string {
  if (!Buffer.isBuffer(key) || key.length !== DEK_BYTES) {
    throw new Error("Decryption key must be a 32-byte (256-bit) Buffer");
  }

  const parts = envelope.split(":");
  if (parts.length !== 4 || parts[0] !== ENVELOPE_VERSION) {
    throw new Error("Invalid encrypted envelope format");
  }

  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");

  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
    throw new Error("Malformed IV or authentication tag");
  }

  const decipher = crypto.createDecipheriv(AES_ALGO, key, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });

  if (aad) {
    decipher.setAAD(Buffer.from(aad, "utf8"));
  }

  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

export function isEncryptedEnvelope(value: string | null | undefined): boolean {
  if (!value) return false;
  const parts = value.split(":");
  return parts.length === 4 && parts[0] === ENVELOPE_VERSION;
}

export function wrapDek(dek: Buffer, kek: Buffer): string {
  if (dek.length !== DEK_BYTES) {
    throw new Error("DEK must be 32 bytes");
  }
  return encryptSecret(dek.toString("base64"), kek, DEK_AAD);
}

export function unwrapDek(wrappedDek: string, kek: Buffer): Buffer {
  const decodedB64 = decryptSecret(wrappedDek, kek, DEK_AAD);
  const dek = Buffer.from(decodedB64, "base64");
  if (dek.length !== DEK_BYTES) {
    zeroBuffer(dek);
    throw new Error("Unwrapped DEK has invalid length");
  }
  return dek;
}

export function generateRecoveryCodes(count = 10): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    let raw = "";
    for (let i = 0; i < 12; i++) {
      raw += RECOVERY_ALPHABET[crypto.randomInt(0, RECOVERY_ALPHABET.length)];
    }
    codes.add(`${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`);
  }
  return Array.from(codes);
}

export function normalizeRecoveryCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function hashRecoveryCode(code: string, saltB64: string): string {
  const normalized = normalizeRecoveryCode(code);
  return crypto
    .createHmac("sha256", Buffer.from(saltB64, "base64"))
    .update(normalized, "utf8")
    .digest("base64");
}
