import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionState } from "@/lib/session";
import { getDb } from "@/db";
import { software, websites } from "@/db/schema";
import {
  parseHostPort,
  pingHttp,
  pingTcp,
  type HealthPingResult,
} from "@/lib/health-ping";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  let scope: "all" | "websites" | "software" = "all";
  let ids: string[] | undefined;

  try {
    const body = await req.json().catch(() => ({}));
    if (body?.scope === "websites" || body?.scope === "software") {
      scope = body.scope;
    }
    if (Array.isArray(body?.ids)) {
      ids = body.ids.filter((v: unknown): v is string => typeof v === "string");
    }
  } catch {
    // default scope = "all"
  }

  const db = getDb();
  const tasks: Array<() => Promise<HealthPingResult>> = [];
  const checkedAt = Date.now();

  if (scope === "all" || scope === "websites") {
    const siteRows = await db
      .select({ id: websites.id, name: websites.name, url: websites.url })
      .from(websites);

    for (const site of siteRows) {
      if (ids && !ids.includes(site.id)) continue;
      if (!site.url?.trim()) continue;
      tasks.push(
        () => pingHttp(site.url).then((res) => ({
          id: site.id,
          kind: "website",
          name: site.name,
          target: site.url,
          method: "http",
          ...res,
          checkedAt,
        })),
      );
    }
  }

  if (scope === "all" || scope === "software") {
    const swRows = await db
      .select({
        id: software.id,
        name: software.name,
        domain: software.domain,
        serverIp: software.serverIp,
      })
      .from(software);

    for (const sw of swRows) {
      if (ids && !ids.includes(sw.id)) continue;
      if (sw.domain?.trim()) {
        tasks.push(
          () => pingHttp(sw.domain!).then((res) => ({
            id: sw.id,
            kind: "software",
            name: sw.name,
            target: sw.domain!,
            method: "http",
            ...res,
            checkedAt,
          })),
        );
      } else if (sw.serverIp?.trim()) {
        const { host, port } = parseHostPort(sw.serverIp);
        tasks.push(
          () => pingTcp(host, port).then((res) => ({
            id: sw.id,
            kind: "software",
            name: sw.name,
            target: sw.serverIp!,
            method: "tcp",
            ...res,
            checkedAt,
          })),
        );
      }
    }
  }

  const results: HealthPingResult[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(8, tasks.length) }, async () => {
    while (next < tasks.length && !req.signal.aborted) {
      const index = next++;
      results[index] = await tasks[index]();
    }
  }));
  const online = results.filter((r) => r.online).length;

  return NextResponse.json({
    results,
    summary: {
      total: results.length,
      online,
      unreachable: results.length - online,
      checkedAt,
    },
  });
}
