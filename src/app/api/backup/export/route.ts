import { NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { exportEncryptedBackup } from "@/lib/backup-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  try {
    const encContent = exportEncryptedBackup(session.context.dek);
    const dateStamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(encContent, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="opsvault-backup-${dateStamp}.enc"`,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to export encrypted backup";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
