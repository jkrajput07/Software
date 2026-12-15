import { z } from "zod";

export const SSH_VPN_PROFILE_TYPES = [
  "ssh",
  "wireguard",
  "openvpn",
  "tailscale",
  "bastion",
  "other",
] as const;
export type SshVpnProfileType = (typeof SSH_VPN_PROFILE_TYPES)[number];

export const SSH_AUTH_TYPES = ["key", "password", "agent", "config_file"] as const;
export type SshAuthType = (typeof SSH_AUTH_TYPES)[number];

export const sshVpnCreateSchema = z.object({
  name: z.string().trim().min(1, "Profile name is required").max(160),
  profileType: z.enum(SSH_VPN_PROFILE_TYPES).default("ssh"),
  host: z.string().trim().min(1, "Host / IP is required").max(200),
  port: z.number().int().min(1).max(65535).default(22),
  username: z.string().trim().max(160).nullable().optional(),
  authType: z.enum(SSH_AUTH_TYPES).default("key"),
  privateKey: z.string().max(50000).nullable().optional(),
  passphrase: z.string().max(1000).nullable().optional(),
  vpnConfig: z.string().max(50000).nullable().optional(),
  jumpHost: z.string().trim().max(200).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).default([]),
});

export type SshVpnCreateInput = z.infer<typeof sshVpnCreateSchema>;

export interface SshVpnSummaryDTO {
  id: string;
  name: string;
  profileType: SshVpnProfileType;
  host: string;
  port: number;
  authType: SshAuthType;
  jumpHost: string | null;
  hasPrivateKey: boolean;
  hasVpnConfig: boolean;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface SshVpnDetailDTO extends SshVpnSummaryDTO {
  username: string | null;
  privateKey: string | null;
  passphrase: string | null;
  vpnConfig: string | null;
  notes: string | null;
}
