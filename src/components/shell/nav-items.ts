import {
  Database,
  Globe,
  KeyRound,
  LayoutDashboard,
  Package,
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
];
