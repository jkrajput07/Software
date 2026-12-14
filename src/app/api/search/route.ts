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
      .limit(8),
    db
      .select({ id: software.id, name: software.name, vendor: software.vendor, version: software.version })
      .from(software)
      .where(or(like(software.name, pattern), like(software.vendor, pattern), like(software.category, pattern)))
      .limit(5),
    db
      .select({ id: dataEntries.id, title: dataEntries.title, entryType: dataEntries.entryType, summary: dataEntries.summary })
      .from(dataEntries)
      .where(or(like(dataEntries.title, pattern), like(dataEntries.summary, pattern), like(dataEntries.category, pattern)))
      .limit(5),
    db
      .select({ id: passwords.id, title: passwords.title, url: passwords.url, category: passwords.category })
      .from(passwords)
      .where(or(like(passwords.title, pattern), like(passwords.url, pattern)))
      .limit(5),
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
      title: r.name,
      subtitle: [r.vendor, r.version].filter(Boolean).join(" • ") || "Software Asset",
      href: "/software",
    })),
    ...entryRows.map((r) => ({
      id: r.id,
      entityType: "data_entry" as const,
      title: r.title,
      subtitle: `${r.entryType}${r.summary ? ` • ${r.summary}` : ""}`,
      href: "/data-entry",
    })),
    ...pwRows.map((r) => ({
      id: r.id,
      entityType: "password" as const,
      title: r.title,
      subtitle: `${r.category}${r.url ? ` • ${r.url}` : ""} • AES-256 Encrypted`,
      href: "/passwords",
    })),
  ];

  return NextResponse.json({ results });
}
