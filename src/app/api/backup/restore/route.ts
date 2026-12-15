import { NextRequest, NextResponse } from "next/server";
import { clearAllInMemoryKeys, getCurrentSessionState } from "@/lib/session";
import { restoreEncryptedBackup } from "@/lib/backup-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  try {
    const text = await req.text();
    if (!text.trim()) {
      return NextResponse.json({ error: "Empty backup payload" }, { status: 400 });
    }
    const result = await restoreEncryptedBackup(text, session.context.dek);
    clearAllInMemoryKeys();
    return NextResponse.json({ restored: true, ...result });
  } catch (err) {
    const message =
      "Failed to restore encrypted backup";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
