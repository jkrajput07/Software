import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { createDependency, listDependencies } from "@/lib/dependency-service";
import { dependencyCreateSchema } from "@/lib/dependency-types";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const data = await listDependencies();
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  try {
    const body = await req.json();
    const parsed = dependencyCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid dependency payload" },
        { status: 400 },
      );
    }

    const created = await createDependency(parsed.data);
    return NextResponse.json({ dependency: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save dependency";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
