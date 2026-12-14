import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSessionCookieToken,
  revokeSessionByToken,
} from "@/lib/session";

export async function POST() {
  const token = await getSessionCookieToken();
  await revokeSessionByToken(token);
  await clearSessionCookie();

  return NextResponse.json({ ok: true });
}
