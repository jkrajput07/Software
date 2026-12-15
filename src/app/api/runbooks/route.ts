import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { createRunbook, listRunbooks } from "@/lib/runbook-service";
import {
  RUNBOOK_CATEGORIES,
  RUNBOOK_SEVERITIES,
  runbookMutationSchema,
  type RunbookCategory,
  type RunbookSeverity,
} from "@/lib/runbook-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const sp = req.nextUrl.searchParams;
  const catParam = sp.get("category");
  const category: RunbookCategory | "all" =
    catParam && (RUNBOOK_CATEGORIES as readonly string[]).includes(catParam)
      ? (catParam as RunbookCategory)
      : "all";

  const sevParam = sp.get("severity");
  const severity: RunbookSeverity | "all" =
    sevParam && (RUNBOOK_SEVERITIES as readonly string[]).includes(sevParam)
      ? (sevParam as RunbookSeverity)
      : "all";

  const result = await listRunbooks({
    category,
    severity,
    search: sp.get("q") ?? "",
  });

  return NextResponse.json(result);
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
    const parsed = runbookMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid runbook payload" },
        { status: 400 },
      );
    }

    const created = await createRunbook(parsed.data);
    return NextResponse.json({ runbook: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save runbook";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
