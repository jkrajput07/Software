import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import {
  addSoftwareCustomField,
  deleteSoftwareCustomField,
} from "@/lib/software-service";
import { customFieldInputSchema } from "@/lib/website-types";

export const dynamic = "force-dynamic";

export async function POST(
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
    const parsed = customFieldInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid custom field" },
        { status: 400 },
      );
    }

    const field = await addSoftwareCustomField(
      id,
      parsed.data,
      session.context.dek,
    );
    if (!field) {
      return NextResponse.json({ error: "Software not found" }, { status: 404 });
    }

    return NextResponse.json({ field }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to add custom field";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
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

  const { id } = await context.params;
  const fieldId = req.nextUrl.searchParams.get("fieldId");
  if (!fieldId) {
    return NextResponse.json(
      { error: "fieldId query parameter is required" },
      { status: 400 },
    );
  }

  const removed = await deleteSoftwareCustomField(id, fieldId);
  if (!removed) {
    return NextResponse.json(
      { error: "Custom field not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, fieldId });
}
