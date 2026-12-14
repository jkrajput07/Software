import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import {
  deleteDataEntry,
  getDataEntryById,
  updateDataEntry,
} from "@/lib/data-entry-service";
import { dataEntryMutationSchema } from "@/lib/data-entry-types";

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
  const entry = await getDataEntryById(id, session.context.dek);
  if (!entry) {
    return NextResponse.json({ error: "Data entry not found" }, { status: 404 });
  }

  return NextResponse.json({ entry });
}

export async function PUT(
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
    const parsed = dataEntryMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid data entry payload" },
        { status: 400 },
      );
    }

    const updated = await updateDataEntry(id, parsed.data, session.context.dek);
    if (!updated) {
      return NextResponse.json({ error: "Data entry not found" }, { status: 404 });
    }

    return NextResponse.json({ entry: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update data entry";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const PATCH = PUT;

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
  const deleted = await deleteDataEntry(id);
  if (!deleted) {
    return NextResponse.json({ error: "Data entry not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id });
}
