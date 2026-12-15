import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import {
  createHardwareAsset,
  listHardwareAssets,
} from "@/lib/hardware-service";
import {
  HARDWARE_TYPES,
  hardwareCreateSchema,
  type HardwareType,
} from "@/lib/hardware-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const typeParam = req.nextUrl.searchParams.get("type");
  const assetType: HardwareType | "all" =
    typeParam && (HARDWARE_TYPES as readonly string[]).includes(typeParam)
      ? (typeParam as HardwareType)
      : "all";

  const result = await listHardwareAssets({
    assetType,
    search: req.nextUrl.searchParams.get("q") ?? "",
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
    const parsed = hardwareCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid hardware payload" },
        { status: 400 },
      );
    }

    const created = await createHardwareAsset(parsed.data, session.context.dek);
    return NextResponse.json({ asset: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save hardware asset";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
