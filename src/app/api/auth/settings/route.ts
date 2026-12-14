import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ALLOWED_AUTO_LOCK_MINUTES,
  getCurrentSessionState,
  updateVaultSettings,
} from "@/lib/session";

const settingsSchema = z.object({
  autoLockMinutes: z
    .number()
    .int()
    .refine(
      (v) => (ALLOWED_AUTO_LOCK_MINUTES as readonly number[]).includes(v),
      "Auto-lock must be 5, 15, 30, or 60 minutes",
    )
    .optional(),
  workspaceName: z.string().trim().min(2).max(64).optional(),
});

export async function PATCH(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Vault is locked or unauthenticated", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  try {
    const body = await req.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings" },
        { status: 400 },
      );
    }

    const updated = await updateVaultSettings(parsed.data);
    return NextResponse.json({
      ok: true,
      autoLockMinutes: updated.autoLockMinutes,
      workspaceName: updated.workspaceName,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
