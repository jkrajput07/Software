import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ALLOWED_AUTO_LOCK_MINUTES,
  initVaultSetup,
  setSessionCookie,
} from "@/lib/session";

const setupInitSchema = z.object({
  workspaceName: z.string().trim().min(2).max(64).default("Eagle Eye"),
  masterPassword: z
    .string()
    .min(12, "Master password must be at least 12 characters")
    .max(128, "Master password is too long"),
  autoLockMinutes: z
    .number()
    .int()
    .refine(
      (v) => (ALLOWED_AUTO_LOCK_MINUTES as readonly number[]).includes(v),
      "Invalid auto-lock interval",
    )
    .default(15),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = setupInitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid setup parameters" },
        { status: 400 },
      );
    }

    const result = await initVaultSetup({
      masterPassword: parsed.data.masterPassword,
      workspaceName: parsed.data.workspaceName,
      autoLockMinutes: parsed.data.autoLockMinutes,
      userAgent: req.headers.get("user-agent"),
    });

    await setSessionCookie(result.sessionToken, 900);

    return NextResponse.json({
      ok: true,
      totp: {
        secretBase32: result.totp.secretBase32,
        otpauthUri: result.totp.otpauthUri,
        qrDataUrl: result.totp.qrDataUrl,
        issuer: result.totp.issuer,
        accountLabel: result.totp.accountLabel,
      },
    });
  } catch (err) {
    const message = err instanceof Error && err.message === "Vault is already initialized" ? err.message : "Failed to initialize vault";
    const status = message.includes("already initialized") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
