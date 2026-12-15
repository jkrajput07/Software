import { NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { analyzePasswordVaultHealth } from "@/lib/password-health";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const report = await analyzePasswordVaultHealth(session.context.dek);
  return NextResponse.json({ health: report });
}
