import { NextResponse } from "next/server";
import { clearSessionCookie, getCurrentSessionState } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST() {
  const state = await getCurrentSessionState(true);

  if (state.state !== "active") {
    if (state.state === "locked") {
      await clearSessionCookie();
    }
    return NextResponse.json(
      {
        authenticated: false,
        locked: state.state === "locked",
        state: state.state,
      },
      { status: 401 },
    );
  }

  return NextResponse.json({
    authenticated: true,
    autoLockMinutes: state.context.vault.autoLockMinutes,
    lastActivityAt: state.context.lastActivityAt,
    idleRemainingMs: state.context.idleRemainingMs,
  });
}
