import { describe, expect, it } from "vitest";
import {
  generateTotpCode,
  generateTotpSetup,
  verifyTotpCode,
} from "@/lib/totp";

describe("Offline TOTP MFA", () => {
  it("generates an offline data-URL QR code and valid otpauth URI", async () => {
    const setup = await generateTotpSetup("Main office");

    expect(setup.secretBase32).toMatch(/^[A-Z2-7]+=*$/);
    expect(setup.otpauthUri).toContain("otpauth://totp/");
    expect(new URL(setup.otpauthUri).searchParams.get("issuer")).toBe("Eagle Eye");
    // Must be locally rendered base64 PNG data URI — never an external URL
    expect(setup.qrDataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("verifies valid codes, rejects invalid codes, and blocks same-step replays", async () => {
    const setup = await generateTotpSetup("TestOperator");
    const t0 = 1_750_000_020_000;
    const validCode = generateTotpCode(setup.secretBase32, t0);

    expect(validCode).toMatch(/^\d{6}$/);

    const firstCheck = verifyTotpCode(setup.secretBase32, validCode, null, t0);
    expect(firstCheck.valid).toBe(true);
    expect(firstCheck.matchedStep).toBeDefined();

    // Replay within the same time step must be rejected
    const replayCheck = verifyTotpCode(
      setup.secretBase32,
      validCode,
      firstCheck.matchedStep,
      t0 + 5_000,
    );
    expect(replayCheck.valid).toBe(false);
    expect(replayCheck.replayed).toBe(true);

    // Next 30s step succeeds
    const nextTime = t0 + 30_000;
    const nextCode = generateTotpCode(setup.secretBase32, nextTime);
    const nextCheck = verifyTotpCode(
      setup.secretBase32,
      nextCode,
      firstCheck.matchedStep,
      nextTime,
    );
    expect(nextCheck.valid).toBe(true);

    // Invalid code rejected
    expect(verifyTotpCode(setup.secretBase32, "000000", null, t0).valid).toBe(
      false,
    );
    expect(verifyTotpCode(setup.secretBase32, "abcdef", null, t0).valid).toBe(
      false,
    );
  });
});
