import { NextResponse } from "next/server";
import {
  countRemainingRecoveryCodes,
  getCurrentSessionState,
} from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await getCurrentSessionState(false);

  if (status.state === "uninitialized") {
    return NextResponse.json({
      setupCompleted: false,
      authenticated: false,
      pendingMfa: false,
      locked: false,
    });
  }

  if (status.state === "active") {
    const remainingRecoveryCodes = await countRemainingRecoveryCodes();
    return NextResponse.json({
      setupCompleted: true,
      authenticated: true,
      pendingMfa: false,
      locked: false,
      workspaceName: status.context.vault.workspaceName,
      autoLockMinutes: status.context.vault.autoLockMinutes,
      lastActivityAt: status.context.lastActivityAt,
      idleRemainingMs: status.context.idleRemainingMs,
      remainingRecoveryCodes,
    });
  }

  return NextResponse.json({
    setupCompleted: true,
    authenticated: false,
    pendingMfa: status.state === "pending_mfa",
    locked: status.state === "locked",
    workspaceName: status.vault.workspaceName,
    autoLockMinutes: status.vault.autoLockMinutes,
  });
}
