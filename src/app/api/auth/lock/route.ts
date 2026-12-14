import { NextRequest, NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSessionCookieToken,
  lockSessionByToken,
} from "@/lib/session";

export async function POST(req: NextRequest) {
  let reason = "manual_lock";
  try {
    const body = await req.json();
    if (typeof body?.reason === "string" && body.reason.length > 0 && body.reason.length <= 64) {
      reason = body.reason;
    }
  } catch {
    // empty body is fine
  }

  const token = await getSessionCookieToken();
  await lockSessionByToken(token, reason);
  await clearSessionCookie();

  return NextResponse.json({ ok: true, locked: true, reason });
}
