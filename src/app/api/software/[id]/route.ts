import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import {
  deleteSoftware,
  getSoftwareById,
  updateSoftware,
} from "@/lib/software-service";
import { softwareMutationSchema } from "@/lib/software-types";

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
  const item = await getSoftwareById(id, session.context.dek);
  if (!item) {
    return NextResponse.json({ error: "Software not found" }, { status: 404 });
  }

  return NextResponse.json({ software: item });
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
    const parsed = softwareMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid software payload" },
        { status: 400 },
      );
    }

    const updated = await updateSoftware(id, parsed.data, session.context.dek);
    if (!updated) {
      return NextResponse.json({ error: "Software not found" }, { status: 404 });
    }

    return NextResponse.json({ software: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update software";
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
  const deleted = await deleteSoftware(id);
  if (!deleted) {
    return NextResponse.json({ error: "Software not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id });
}
