import { NextRequest, NextResponse } from "next/server";
import { like, or } from "drizzle-orm";
import { getDb } from "@/db";
import { dataEntries, passwords, software, websites } from "@/db/schema";
import { getCurrentSessionState } from "@/lib/session";

export const dynamic = "force-dynamic";

export interface GlobalSearchResult {
  id: string;
  entityType: "website" | "software" | "data_entry" | "password";
  title: string;
  subtitle: string;
  href: string;
}

export async function GET(req: NextRequest) {
  const session = await getCurrentSessionState(true);
  if (session.state !== "active") {
    return NextResponse.json(
      { error: "Unauthorized", locked: session.state === "locked" },
      { status: 401 },
    );
  }

  const query = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (!query) {
    return NextResponse.json({ results: [] as GlobalSearchResult[] });
  }

  const pattern = `%${query}%`;
  const db = getDb();

  // Only indexed non-secret metadata columns are searched — encrypted secrets stay at rest.
  const [siteRows, swRows, entryRows, pwRows] = await Promise.all([
    db
      .select({
        id: websites.id,
        name: websites.name,
        url: websites.url,
        status: websites.status,
        techStack: websites.techStack,
      })
      .from(websites)
      .where(
        or(
          like(websites.name, pattern),
          like(websites.url, pattern),
          like(websites.techStack, pattern),
          like(websites.primaryEmail, pattern),
          like(websites.cloudflareTunnelId, pattern),
          like(websites.githubRepo, pattern),
        ),
      )
      .limit(6),
    db
      .select({
        id: software.id,
        name: software.name,
        version: software.version,
        hosting: software.hosting,
        serverIp: software.serverIp,
        domain: software.domain,
      })
      .from(software)
      .where(
        or(
          like(software.name, pattern),
          like(software.version, pattern),
          like(software.domain, pattern),
          like(software.techStack, pattern),
          like(software.serverIp, pattern),
          like(software.serverOs, pattern),
          like(software.githubRepo, pattern),
        ),
      )
      .limit(6),
    db
      .select({
        id: dataEntries.id,
        title: dataEntries.title,
        websiteName: dataEntries.websiteName,
        category: dataEntries.category,
        recordCount: dataEntries.recordCount,
      })
      .from(dataEntries)
      .where(
        or(
          like(dataEntries.title, pattern),
          like(dataEntries.websiteName, pattern),
          like(dataEntries.category, pattern),
          like(dataEntries.customCategory, pattern),
          like(dataEntries.summary, pattern),
        ),
      )
      .limit(6),
    db
      .select({
        id: passwords.id,
        title: passwords.title,
        url: passwords.url,
        category: passwords.category,
      })
      .from(passwords)
      .where(
        or(
          like(passwords.title, pattern),
          like(passwords.url, pattern),
          like(passwords.category, pattern),
        ),
      )
      .limit(6),
  ]);

  const results: GlobalSearchResult[] = [
    ...siteRows.map((r) => ({
      id: r.id,
      entityType: "website" as const,
      title: r.name,
      subtitle: `${r.status.toUpperCase()} • ${r.url}${r.techStack ? ` • ${r.techStack}` : ""}`,
      href: `/websites?select=${r.id}`,
    })),
    ...swRows.map((r) => ({
      id: r.id,
      entityType: "software" as const,
      title: r.version ? `${r.name} v${r.version.replace(/^v/i, "")}` : r.name,
      subtitle: [
        r.hosting.replace("_", " ").toUpperCase(),
        r.serverIp,
        r.domain,
      ]
        .filter(Boolean)
        .join(" • "),
      href: `/software?select=${r.id}`,
    })),
    ...entryRows.map((r) => ({
      id: r.id,
      entityType: "data_entry" as const,
      title: r.title,
      subtitle: [
        r.category || "Data Entry",
        r.websiteName,
        `${r.recordCount} records`,
      ]
        .filter(Boolean)
        .join(" • "),
      href: `/data-entry?select=${r.id}`,
    })),
    ...pwRows.map((r) => ({
      id: r.id,
      entityType: "password" as const,
      title: r.title,
      subtitle: `${r.category.replace("_", " ").toUpperCase()}${r.url ? ` • ${r.url}` : ""} • AES-256 Encrypted`,
      href: `/passwords?select=${r.id}`,
    })),
  ];

  return NextResponse.json({ results });
}
