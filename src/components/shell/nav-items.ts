import {
  Activity,
  BookOpen,
  Database,
  FileCode2,
  Globe,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  Network,
  Package,
  Receipt,
  Terminal,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  shortcut: string;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    shortcut: "G D",
    description: "Operational overview, KPIs & vault telemetry",
  },
  {
    label: "Websites",
    href: "/websites",
    icon: Globe,
    shortcut: "G W",
    description: "Domains, hosting, SSL certificates & endpoints",
  },
  {
    label: "Software",
    href: "/software",
    icon: Package,
    shortcut: "G S",
    description: "Software licenses, seats, renewals & keys",
  },
  {
    label: "Data Entry",
    href: "/data-entry",
    icon: Database,
    shortcut: "G E",
    description: "Structured encrypted operational records & SOPs",
  },
  {
    label: "Password Vault",
    href: "/passwords",
    icon: KeyRound,
    shortcut: "G P",
    description: "AES-256-GCM credentials, API keys & SSH secrets",
  },
  {
    label: "Config Vault",
    href: "/env-vault",
    icon: FileCode2,
    shortcut: "G C",
    description: "Encrypted .env, appsettings.json & nginx.conf snapshots",
  },
  {
    label: "Incident Log",
    href: "/incidents",
    icon: Activity,
    shortcut: "G I",
    description: "Maintenance, SSL renewals, bug fixes & outage timeline",
  },
  {
    label: "Runbooks",
    href: "/runbooks",
    icon: BookOpen,
    shortcut: "G R",
    description: "Searchable recovery SOPs & one-click terminal commands",
  },
  {
    label: "Dependency Map",
    href: "/dependencies",
    icon: Network,
    shortcut: "G M",
    description: "Visual dependency graph & shared resource impact view",
  },
  {
    label: "SSH & VPN",
    href: "/ssh-vpn",
    icon: Terminal,
    shortcut: "G K",
    description: "Encrypted SSH hosts, .pem/.ppk keys & VPN profiles",
  },
  {
    label: "Licenses",
    href: "/licenses",
    icon: Receipt,
    shortcut: "G L",
    description: "Subscriptions, renewal alerts, costs & vendor billing",
  },
  {
    label: "Hardware",
    href: "/hardware",
    icon: HardDrive,
    shortcut: "G H",
    description: "Servers, static LAN IPs, routers, NAS & device credentials",
  },
];
