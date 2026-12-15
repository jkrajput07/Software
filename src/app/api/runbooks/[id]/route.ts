import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import {
  deleteRunbook,
  getRunbookById,
  updateRunbook,
} from "@/lib/runbook-service";
import { runbookMutationSchema } from "@/lib/runbook-types";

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
  const runbook = await getRunbookById(id);
  if (!runbook) {
    return NextResponse.json({ error: "Runbook not found" }, { status: 404 });
  }
  return NextResponse.json({ runbook });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = runbookMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid runbook payload" },
        { status: 400 },
      );
    }

    const updated = await updateRunbook(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Runbook not found" }, { status: 404 });
    }
    return NextResponse.json({ runbook: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update runbook";
    return NextResponse.json({ error: message }, { status: 500 });
  }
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
  const deleted = await deleteRunbook(id);
  if (!deleted) {
    return NextResponse.json({ error: "Runbook not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
