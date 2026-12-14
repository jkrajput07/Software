import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import {
  deletePassword,
  getPasswordById,
  togglePasswordFavorite,
  updatePassword,
} from "@/lib/password-service";
import { passwordMutationSchema } from "@/lib/password-types";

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
  const item = await getPasswordById(id, session.context.dek);
  if (!item) {
    return NextResponse.json({ error: "Vault item not found" }, { status: 404 });
  }

  return NextResponse.json({ password: item });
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
    const parsed = passwordMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid password payload" },
        { status: 400 },
      );
    }

    const updated = await updatePassword(id, parsed.data, session.context.dek);
    if (!updated) {
      return NextResponse.json(
        { error: "Vault item not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ password: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update password";
    return NextResponse.json({ error: message }, { status: 500 });
  }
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

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  if (body?.toggleFavorite === true) {
    const toggled = await togglePasswordFavorite(id);
    if (!toggled) {
      return NextResponse.json(
        { error: "Vault item not found" },
        { status: 404 },
      );
    }
    return NextResponse.json(toggled);
  }

  const parsed = passwordMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid password payload" },
      { status: 400 },
    );
  }
  const updated = await updatePassword(id, parsed.data, session.context.dek);
  if (!updated) {
    return NextResponse.json({ error: "Vault item not found" }, { status: 404 });
  }
  return NextResponse.json({ password: updated });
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
  const deleted = await deletePassword(id);
  if (!deleted) {
    return NextResponse.json({ error: "Vault item not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}
