import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { changeMasterPassword, getCurrentSessionState } from "@/lib/session";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current Master Password is required"),
  newPassword: z.string().min(10, "New Master Password must be at least 10 characters"),
  totpCode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit 2FA code"),
});

export async function POST(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Vault is locked or unauthenticated", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  try {
    const body = await req.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 },
      );
    }

    const result = await changeMasterPassword(parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to change Master Password" },
      { status: 500 },
    );
  }
}
