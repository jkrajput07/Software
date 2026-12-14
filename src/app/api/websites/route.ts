import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { createWebsite, listWebsites } from "@/lib/websites-service";
import {
  WEBSITE_STATUSES,
  websiteMutationSchema,
  type WebsiteStatus,
} from "@/lib/website-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const statusParam = req.nextUrl.searchParams.get("status");
  const status: WebsiteStatus | "all" =
    statusParam && (WEBSITE_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as WebsiteStatus)
      : "all";
  const search = req.nextUrl.searchParams.get("q") ?? "";
  const alertOnly = req.nextUrl.searchParams.get("alerts") === "1";

  const result = await listWebsites({ status, search, alertOnly });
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
    const parsed = websiteMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid website payload" },
        { status: 400 },
      );
    }

    const created = await createWebsite(parsed.data, session.context.dek);
    return NextResponse.json({ website: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create website";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
