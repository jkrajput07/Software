import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import {
  deleteHardwareAsset,
  getHardwareAssetById,
} from "@/lib/hardware-service";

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
  const asset = await getHardwareAssetById(id, session.context.dek);
  if (!asset) {
    return NextResponse.json({ error: "Hardware asset not found" }, { status: 404 });
  }
  return NextResponse.json({ asset });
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
  const deleted = await deleteHardwareAsset(id);
  if (!deleted) {
    return NextResponse.json({ error: "Hardware asset not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
