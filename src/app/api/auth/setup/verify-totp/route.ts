import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  completeVaultSetup,
  getSessionCookieToken,
  setSessionCookie,
} from "@/lib/session";

const verifySetupSchema = z.object({
  totpCode: z.string().trim().min(6).max(8).optional(),
  skipTotp: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const token = await getSessionCookieToken();
    if (!token) {
      return NextResponse.json(
        { error: "Setup session missing. Please restart Step 1." },
        { status: 401 },
      );
    }

    const body = await req.json();
    const parsed = verifySetupSchema.safeParse(body);
    if (!parsed.success || (!parsed.data.skipTotp && !parsed.data.totpCode)) {
      return NextResponse.json(
        { error: "Enter a valid 6-digit TOTP code." },
        { status: 400 },
      );
    }

    const result = await completeVaultSetup({
      sessionToken: token,
      totpCode: parsed.data.totpCode,
      skipTotp: parsed.data.skipTotp,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    // Refresh cookie with full active session lifetime
    await setSessionCookie(token, 43200);

    return NextResponse.json({
      ok: true,
      recoveryCodes: result.recoveryCodes,
      workspaceName: result.workspaceName,
      autoLockMinutes: result.autoLockMinutes,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Verification failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
