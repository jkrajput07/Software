import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { createIncident, listIncidents } from "@/lib/incident-service";
import {
  INCIDENT_CATEGORIES,
  INCIDENT_ENTITY_TYPES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  incidentCreateSchema,
  type IncidentCategory,
  type IncidentEntityType,
  type IncidentSeverity,
  type IncidentStatus,
} from "@/lib/incident-types";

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
  const entityTypeParam = sp.get("entityType");
  const entityType: IncidentEntityType | "all" =
    entityTypeParam &&
    (INCIDENT_ENTITY_TYPES as readonly string[]).includes(entityTypeParam)
      ? (entityTypeParam as IncidentEntityType)
      : "all";

  const catParam = sp.get("category");
  const category: IncidentCategory | "all" =
    catParam && (INCIDENT_CATEGORIES as readonly string[]).includes(catParam)
      ? (catParam as IncidentCategory)
      : "all";

  const sevParam = sp.get("severity");
  const severity: IncidentSeverity | "all" =
    sevParam && (INCIDENT_SEVERITIES as readonly string[]).includes(sevParam)
      ? (sevParam as IncidentSeverity)
      : "all";

  const statusParam = sp.get("status");
  const status: IncidentStatus | "all" =
    statusParam && (INCIDENT_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as IncidentStatus)
      : "all";

  const result = await listIncidents({
    entityType,
    entityId: sp.get("entityId") ?? undefined,
    category,
    severity,
    status,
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
    const parsed = incidentCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid incident payload" },
        { status: 400 },
      );
    }

    const created = await createIncident(parsed.data);
    return NextResponse.json({ incident: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to log incident";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
