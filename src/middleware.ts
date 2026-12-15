import { NextRequest, NextResponse } from "next/server";

export function middleware(req: NextRequest) {
  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  const isCloudMode = process.env.OPSVAULT_HTTPS === "true" || process.env.RENDER === "true";
  const isLocalHost = Boolean(host && /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host));
  if (!host || (!isCloudMode && !isLocalHost) ||
      req.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && origin !== "http://" + host && origin !== "https://" + host)) {
    return NextResponse.json({ error: isCloudMode ? "Forbidden origin" : "Local requests only" }, { status: 403 });
  }
  const limit = req.nextUrl.pathname === "/api/backup/restore" ? 67108864 : 4194304;
  if (Number(req.headers.get("content-length")) > limit) {
    return NextResponse.json({ error: "Request too large" }, { status: 413 });
  }
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: "/api/:path*" };
