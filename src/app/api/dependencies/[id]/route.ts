import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { deleteDependency } from "@/lib/dependency-service";

export const dynamic = "force-dynamic";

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
  const deleted = await deleteDependency(id);
  if (!deleted) {
    return NextResponse.json({ error: "Dependency not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
