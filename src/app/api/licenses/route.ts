import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { createLicense, listLicenses } from "@/lib/license-service";
import { licenseCreateSchema } from "@/lib/license-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const result = await listLicenses(session.context.dek, {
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
    const parsed = licenseCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid license payload" },
        { status: 400 },
      );
    }

    const created = await createLicense(parsed.data, session.context.dek);
    return NextResponse.json({ license: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save license";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
