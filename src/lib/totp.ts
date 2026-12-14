import * as OTPAuth from "otpauth";
import QRCode from "qrcode";

const TOTP_ISSUER = "OpsVault Control Center";
const TOTP_PERIOD = 30;
const TOTP_DIGITS = 6;
const TOTP_ALGORITHM = "SHA1";

export interface TotpSetupPayload {
  secretBase32: string;
  otpauthUri: string;
  qrDataUrl: string;
  issuer: string;
  accountLabel: string;
  period: number;
  digits: number;
}

function buildTotpInstance(secretBase32: string, accountLabel = "Operator"): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: TOTP_ISSUER,
    label: accountLabel,
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
}

export async function generateTotpSetup(
  accountLabel = "Operator",
): Promise<TotpSetupPayload> {
  const secret = new OTPAuth.Secret({ size: 20 });
  const secretBase32 = secret.base32;
  const totp = buildTotpInstance(secretBase32, accountLabel);
  const otpauthUri = totp.toString();

  // Generated 100% locally in Node.js — zero external network requests.
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#09090B",
      light: "#FFFFFF",
    },
  });

  return {
    secretBase32,
    otpauthUri,
    qrDataUrl,
    issuer: TOTP_ISSUER,
    accountLabel,
    period: TOTP_PERIOD,
    digits: TOTP_DIGITS,
  };
}

export function generateTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
): string {
  const totp = buildTotpInstance(secretBase32);
  return totp.generate({ timestamp: timestampMs });
}

export function verifyTotpCode(
  secretBase32: string,
  rawToken: string,
  lastUsedStep?: number | null,
  timestampMs = Date.now(),
): { valid: boolean; matchedStep?: number; replayed?: boolean } {
  const normalized = rawToken.replace(/\s+/g, "").trim();
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false };
  }

  const totp = buildTotpInstance(secretBase32);
  const delta = totp.validate({
    token: normalized,
    window: 1,
    timestamp: timestampMs,
  });

  if (delta === null) {
    return { valid: false };
  }

  const currentStep = Math.floor(timestampMs / (TOTP_PERIOD * 1000));
  const matchedStep = currentStep + delta;

  if (
    lastUsedStep !== undefined &&
    lastUsedStep !== null &&
    matchedStep <= lastUsedStep
  ) {
    return { valid: false, replayed: true };
  }

  return { valid: true, matchedStep };
}
