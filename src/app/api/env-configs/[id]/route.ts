import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { deleteEnvConfig, getEnvConfigById } from "@/lib/env-config-service";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const { id } = await context.params;
  const config = await getEnvConfigById(id, session.context.dek);
  if (!config) {
    return NextResponse.json({ error: "Config snapshot not found" }, { status: 404 });
  }

  return NextResponse.json({ config });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const { id } = await context.params;
  const deleted = await deleteEnvConfig(id);
  if (!deleted) {
    return NextResponse.json({ error: "Config snapshot not found" }, { status: 404 });
  }

  return NextResponse.json({ deleted: true });
}
