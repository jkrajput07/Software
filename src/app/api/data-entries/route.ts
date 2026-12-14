import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { createDataEntry, listDataEntries } from "@/lib/data-entry-service";
import {
  DATA_ENTRY_CATEGORIES,
  DATA_ENTRY_STATUSES,
  dataEntryMutationSchema,
  type DataEntryCategory,
  type DataEntryStatus,
} from "@/lib/data-entry-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const catParam = req.nextUrl.searchParams.get("category");
  const category: DataEntryCategory | "all" =
    catParam && (DATA_ENTRY_CATEGORIES as readonly string[]).includes(catParam)
      ? (catParam as DataEntryCategory)
      : "all";

  const statusParam = req.nextUrl.searchParams.get("status");
  const status: DataEntryStatus | "all" =
    statusParam && (DATA_ENTRY_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as DataEntryStatus)
      : "all";

  const websiteId = req.nextUrl.searchParams.get("websiteId") ?? "all";
  const search = req.nextUrl.searchParams.get("q") ?? "";

  const result = await listDataEntries({ category, status, websiteId, search });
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
    const parsed = dataEntryMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid data entry payload" },
        { status: 400 },
      );
    }

    const created = await createDataEntry(parsed.data, session.context.dek);
    return NextResponse.json({ entry: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create data entry";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
