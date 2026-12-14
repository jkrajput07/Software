import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getSessionCookieToken,
  setSessionCookie,
  verifyMfaAndActivate,
} from "@/lib/session";

const mfaSchema = z.object({
  method: z.enum(["totp", "recovery"]).default("totp"),
  code: z.string().trim().min(6, "Verification code is required").max(32),
});

export async function POST(req: NextRequest) {
  try {
    const token = await getSessionCookieToken();
    if (!token) {
      return NextResponse.json(
        { error: "Session missing. Please re-enter your Master Password." },
        { status: 401 },
      );
    }

    const body = await req.json();
    const parsed = mfaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid verification code format." },
        { status: 400 },
      );
    }

    const result = await verifyMfaAndActivate({
      sessionToken: token,
      method: parsed.data.method,
      code: parsed.data.code,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await setSessionCookie(token, 43200);

    return NextResponse.json({
      ok: true,
      usedRecoveryCode: result.usedRecoveryCode,
      remainingRecoveryCodes: result.remainingRecoveryCodes,
      autoLockMinutes: result.autoLockMinutes,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "MFA verification failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
