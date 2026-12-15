import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import {
  createSshVpnProfile,
  listSshVpnProfiles,
} from "@/lib/ssh-vpn-service";
import {
  SSH_VPN_PROFILE_TYPES,
  sshVpnCreateSchema,
  type SshVpnProfileType,
} from "@/lib/ssh-vpn-types";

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
  const profileType: SshVpnProfileType | "all" =
    typeParam && (SSH_VPN_PROFILE_TYPES as readonly string[]).includes(typeParam)
      ? (typeParam as SshVpnProfileType)
      : "all";

  const result = await listSshVpnProfiles({
    profileType,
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
    const parsed = sshVpnCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid SSH/VPN payload" },
        { status: 400 },
      );
    }

    const created = await createSshVpnProfile(parsed.data, session.context.dek);
    return NextResponse.json({ profile: created }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save SSH/VPN profile";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
