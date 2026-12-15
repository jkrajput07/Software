import crypto from "node:crypto";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { sshVpnProfiles, type SshVpnProfileRow } from "@/db/schema";
import { decryptField, encryptField } from "./vault-helpers";
import type {
  SshVpnCreateInput,
  SshVpnDetailDTO,
  SshVpnProfileType,
  SshVpnSummaryDTO,
} from "./ssh-vpn-types";

function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

function toSummary(row: SshVpnProfileRow): SshVpnSummaryDTO {
  return {
    id: row.id,
    name: row.name,
    profileType: row.profileType,
    host: row.host,
    port: row.port,
    authType: row.authType,
    jumpHost: row.jumpHost,
    hasPrivateKey: Boolean(row.privateKeyEnc),
    hasVpnConfig: Boolean(row.vpnConfigEnc),
    tags: parseTags(row.tags),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listSshVpnProfiles(options: {
  profileType?: SshVpnProfileType | "all";
  search?: string;
} = {}): Promise<{ profiles: SshVpnSummaryDTO[]; total: number }> {
  const db = getDb();
  const conditions = [];

  if (options.profileType && options.profileType !== "all") {
    conditions.push(eq(sshVpnProfiles.profileType, options.profileType));
  }
  if (options.search && options.search.trim()) {
    const pattern = `%${options.search.trim()}%`;
    conditions.push(
      or(
        ilike(sshVpnProfiles.name, pattern),
        ilike(sshVpnProfiles.host, pattern),
        ilike(sshVpnProfiles.jumpHost, pattern),
        ilike(sshVpnProfiles.tags, pattern),
      ),
    );
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(sshVpnProfiles)
          .where(and(...conditions))
          .orderBy(desc(sshVpnProfiles.updatedAt))
      : await db
          .select()
          .from(sshVpnProfiles)
          .orderBy(desc(sshVpnProfiles.updatedAt));

  return { profiles: rows.map(toSummary), total: rows.length };
}

export async function getSshVpnProfileById(
  id: string,
  dek: Buffer,
): Promise<SshVpnDetailDTO | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(sshVpnProfiles)
    .where(eq(sshVpnProfiles.id, id));
  if (!row) return null;

  return {
    ...toSummary(row),
    username: decryptField(row.usernameEnc, dek, "ssh_vpn_profiles", row.id, "usernameEnc"),
    privateKey: decryptField(row.privateKeyEnc, dek, "ssh_vpn_profiles", row.id, "privateKeyEnc"),
    passphrase: decryptField(row.passphraseEnc, dek, "ssh_vpn_profiles", row.id, "passphraseEnc"),
    vpnConfig: decryptField(row.vpnConfigEnc, dek, "ssh_vpn_profiles", row.id, "vpnConfigEnc"),
    notes: decryptField(row.notesEnc, dek, "ssh_vpn_profiles", row.id, "notesEnc"),
  };
}

export async function createSshVpnProfile(
  input: SshVpnCreateInput,
  dek: Buffer,
): Promise<SshVpnDetailDTO> {
  const db = getDb();
  const now = Date.now();
  const id = crypto.randomUUID();

  await db.insert(sshVpnProfiles).values({
    id,
    name: input.name,
    profileType: input.profileType,
    host: input.host,
    port: input.port,
    usernameEnc: encryptField(input.username, dek, "ssh_vpn_profiles", id, "usernameEnc"),
    authType: input.authType,
    privateKeyEnc: encryptField(input.privateKey, dek, "ssh_vpn_profiles", id, "privateKeyEnc"),
    passphraseEnc: encryptField(input.passphrase, dek, "ssh_vpn_profiles", id, "passphraseEnc"),
    vpnConfigEnc: encryptField(input.vpnConfig, dek, "ssh_vpn_profiles", id, "vpnConfigEnc"),
    jumpHost: input.jumpHost?.trim() || null,
    notesEnc: encryptField(input.notes, dek, "ssh_vpn_profiles", id, "notesEnc"),
    tags: JSON.stringify(input.tags ?? []),
    createdAt: now,
    updatedAt: now,
  });

  const created = await getSshVpnProfileById(id, dek);
  if (!created) throw new Error("Failed to load created SSH/VPN profile");
  return created;
}

export async function deleteSshVpnProfile(id: string): Promise<boolean> {
  const db = getDb();
  const [existing] = await db
    .select({ id: sshVpnProfiles.id })
    .from(sshVpnProfiles)
    .where(eq(sshVpnProfiles.id, id));
  if (!existing) return false;
  await db.delete(sshVpnProfiles).where(eq(sshVpnProfiles.id, id));
  return true;
}
