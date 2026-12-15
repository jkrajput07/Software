import { NextRequest, NextResponse } from "next/server";
import { ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import {
  dataEntries,
  envConfigs,
  hardwareAssets,
  incidentLogs,
  licenses,
  passwords,
  runbooks,
  software,
  sshVpnProfiles,
  websites,
} from "@/db/schema";
import { getCurrentSessionState } from "@/lib/session";

export const dynamic = "force-dynamic";

export interface GlobalSearchResult {
  id: string;
  entityType:
    | "website"
    | "software"
    | "data_entry"
    | "password"
    | "env_config"
    | "incident"
    | "runbook"
    | "ssh_vpn"
    | "license"
    | "hardware";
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
  const [
    siteRows,
    swRows,
    entryRows,
    pwRows,
    envRows,
    incRows,
    rbRows,
    sshRows,
    licRows,
    hwRows,
  ] = await Promise.all([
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
          ilike(websites.name, pattern),
          ilike(websites.url, pattern),
          ilike(websites.techStack, pattern),
          ilike(websites.primaryEmail, pattern),
          ilike(websites.cloudflareTunnelId, pattern),
          ilike(websites.githubRepo, pattern),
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
          ilike(software.name, pattern),
          ilike(software.version, pattern),
          ilike(software.domain, pattern),
          ilike(software.techStack, pattern),
          ilike(software.serverIp, pattern),
          ilike(software.serverOs, pattern),
          ilike(software.githubRepo, pattern),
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
          ilike(dataEntries.title, pattern),
          ilike(dataEntries.websiteName, pattern),
          ilike(dataEntries.category, pattern),
          ilike(dataEntries.customCategory, pattern),
          ilike(dataEntries.summary, pattern),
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
          ilike(passwords.title, pattern),
          ilike(passwords.url, pattern),
          ilike(passwords.category, pattern),
        ),
      )
      .limit(6),
    db
      .select({
        id: envConfigs.id,
        filename: envConfigs.filename,
        environment: envConfigs.environment,
        entityName: envConfigs.entityName,
        version: envConfigs.version,
      })
      .from(envConfigs)
      .where(
        or(
          ilike(envConfigs.filename, pattern),
          ilike(envConfigs.entityName, pattern),
          ilike(envConfigs.notes, pattern),
        ),
      )
      .limit(6),
    db
      .select({
        id: incidentLogs.id,
        title: incidentLogs.title,
        severity: incidentLogs.severity,
        category: incidentLogs.category,
        entityName: incidentLogs.entityName,
      })
      .from(incidentLogs)
      .where(
        or(
          ilike(incidentLogs.title, pattern),
          ilike(incidentLogs.entityName, pattern),
          ilike(incidentLogs.notes, pattern),
        ),
      )
      .limit(6),
    db
      .select({
        id: runbooks.id,
        title: runbooks.title,
        category: runbooks.category,
        severity: runbooks.severity,
        summary: runbooks.summary,
      })
      .from(runbooks)
      .where(
        or(
          ilike(runbooks.title, pattern),
          ilike(runbooks.summary, pattern),
          ilike(runbooks.tags, pattern),
        ),
      )
      .limit(6),
    db
      .select({
        id: sshVpnProfiles.id,
        name: sshVpnProfiles.name,
        host: sshVpnProfiles.host,
        profileType: sshVpnProfiles.profileType,
      })
      .from(sshVpnProfiles)
      .where(
        or(
          ilike(sshVpnProfiles.name, pattern),
          ilike(sshVpnProfiles.host, pattern),
        ),
      )
      .limit(6),
    db
      .select({
        id: licenses.id,
        name: licenses.name,
        vendor: licenses.vendor,
        billingCycle: licenses.billingCycle,
      })
      .from(licenses)
      .where(
        or(ilike(licenses.name, pattern), ilike(licenses.vendor, pattern)),
      )
      .limit(6),
    db
      .select({
        id: hardwareAssets.id,
        name: hardwareAssets.name,
        ipAddress: hardwareAssets.ipAddress,
        assetType: hardwareAssets.assetType,
      })
      .from(hardwareAssets)
      .where(
        or(
          ilike(hardwareAssets.name, pattern),
          ilike(hardwareAssets.ipAddress, pattern),
          ilike(hardwareAssets.location, pattern),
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
    ...envRows.map((r) => ({
      id: r.id,
      entityType: "env_config" as const,
      title: `${r.filename} (v${r.version})`,
      subtitle: `${r.environment.toUpperCase()}${r.entityName ? ` • ${r.entityName}` : ""} • AES-256 Encrypted`,
      href: `/env-vault`,
    })),
    ...incRows.map((r) => ({
      id: r.id,
      entityType: "incident" as const,
      title: r.title,
      subtitle: `${r.severity.toUpperCase()} • ${r.category.replace("_", " ")}${r.entityName ? ` • ${r.entityName}` : ""}`,
      href: `/incidents`,
    })),
    ...rbRows.map((r) => ({
      id: r.id,
      entityType: "runbook" as const,
      title: r.title,
      subtitle: `${r.severity.toUpperCase()} • ${r.category.toUpperCase()}${r.summary ? ` • ${r.summary}` : ""}`,
      href: `/runbooks`,
    })),
    ...sshRows.map((r) => ({
      id: r.id,
      entityType: "ssh_vpn" as const,
      title: r.name,
      subtitle: `${r.profileType.toUpperCase()} • ${r.host} • AES-256 Encrypted`,
      href: `/ssh-vpn`,
    })),
    ...licRows.map((r) => ({
      id: r.id,
      entityType: "license" as const,
      title: r.name,
      subtitle: `${r.vendor || "Subscription"} • ${r.billingCycle.toUpperCase()}`,
      href: `/licenses`,
    })),
    ...hwRows.map((r) => ({
      id: r.id,
      entityType: "hardware" as const,
      title: r.name,
      subtitle: `${r.assetType.toUpperCase()}${r.ipAddress ? ` • ${r.ipAddress}` : ""}`,
      href: `/hardware`,
    })),
  ];

  return NextResponse.json({ results });
}
