import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { createSoftware, listSoftware } from "@/lib/software-service";
import {
  SERVER_HEALTH_STATUSES,
  SOFTWARE_HOSTINGS,
  softwareMutationSchema,
  type ServerHealthStatus,
  type SoftwareHosting,
} from "@/lib/software-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const hostingParam = req.nextUrl.searchParams.get("hosting");
  const hosting: SoftwareHosting | "all" =
    hostingParam && (SOFTWARE_HOSTINGS as readonly string[]).includes(hostingParam)
      ? (hostingParam as SoftwareHosting)
      : "all";

  const healthParam = req.nextUrl.searchParams.get("health");
  const health: ServerHealthStatus | "all" | "issues" =
    healthParam === "issues"
      ? "issues"
      : healthParam &&
          (SERVER_HEALTH_STATUSES as readonly string[]).includes(healthParam)
        ? (healthParam as ServerHealthStatus)
        : "all";

  const search = req.nextUrl.searchParams.get("q") ?? "";

  const result = await listSoftware({ hosting, health, search });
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
    const parsed = softwareMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid software payload" },
        { status: 400 },
      );
    }

    const created = await createSoftware(parsed.data, session.context.dek);
    return NextResponse.json({ software: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create software";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
