import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import {
  createEnvConfigSnapshot,
  listEnvConfigs,
} from "@/lib/env-config-service";
import {
  ENV_CONFIG_ENTITY_TYPES,
  ENV_CONFIG_FORMATS,
  envConfigCreateSchema,
  type EnvConfigEntityType,
  type EnvConfigFormat,
} from "@/lib/env-config-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const entityTypeParam = req.nextUrl.searchParams.get("entityType");
  const entityType: EnvConfigEntityType | "all" =
    entityTypeParam &&
    (ENV_CONFIG_ENTITY_TYPES as readonly string[]).includes(entityTypeParam)
      ? (entityTypeParam as EnvConfigEntityType)
      : "all";

  const entityId = req.nextUrl.searchParams.get("entityId") ?? undefined;

  const formatParam = req.nextUrl.searchParams.get("format");
  const fileFormat: EnvConfigFormat | "all" =
    formatParam && (ENV_CONFIG_FORMATS as readonly string[]).includes(formatParam)
      ? (formatParam as EnvConfigFormat)
      : "all";

  const search = req.nextUrl.searchParams.get("q") ?? "";
  const latestOnly = req.nextUrl.searchParams.get("allVersions") !== "1";

  const result = await listEnvConfigs({
    entityType,
    entityId,
    fileFormat,
    search,
    latestOnly,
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
    const parsed = envConfigCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid config payload" },
        { status: 400 },
      );
    }

    const created = await createEnvConfigSnapshot(
      parsed.data,
      session.context.dek,
    );
    return NextResponse.json({ config: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save config snapshot";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
