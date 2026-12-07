---
name: "DevVault Control Center"
description: "Precision local-first developer console and AES-256-GCM encrypted credential vault aesthetic with cool-slate surfaces, dark slate navigation rail, cobalt primary actions, and tabular monospace telemetry."
---

## Overview

DevVault Control Center is a local-first personal technical project management and encrypted credential vault desktop web application for solo software engineers, technical founders, and system architects. The visual language is **Precision Developer Console**—inspired by Linear, Stripe Dashboard, and modern cloud control planes. It prioritizes high information density, scannable hierarchy, strict WCAG 2.2 AA contrast in both Light and Dark modes, and zero visual noise.

Every surface is structured to convey local-first reliability, cryptographic rigor, and instant operational clarity. Status semantics (PostgreSQL health, 2FA posture, AES-256-GCM vault leases, and overdue alerts) are communicated through crisp, restrained badges paired with explicit text labels and icons.

## Colors

The palette pairs a cool-slate neutral canvas (`#F1F5F9` in light mode, `#0F141B` in dark mode) with elevated crisp card surfaces (`#FFFFFF` / `#161D26`) and subtle 1px structural borders (`#E2E8F0` / `#263242`). Across both themes, the persistent 236px left navigation rail remains anchored in deep slate (`#1E2530`) to frame the workspace.

- **Cobalt Primary (`#2563EB`):** High-contrast primary actions, active navigation indicators, focus rings, and interactive links.
- **Semantic Status:** Emerald (`#047857`) for verified backups, active PostgreSQL connections, and unlocked AES-256-GCM vault leases; Amber (`#B45309`) for expiring credentials and maintenance warnings; Crimson (`#B91C1C`) for overdue alerts, lock/revoke actions, and destructive confirmations.

```yaml
colors:
  cobalt: "#2563EB"
  on-cobalt: "#FFFFFF"
  sidebar-bg: "#1E2530"
  sidebar-surface: "#27303F"
  sidebar-border: "#1F2937"
  sidebar-text: "#D1D5DB"
  sidebar-text-muted: "#9CA3AF"
  sidebar-text-active: "#FFFFFF"
  emerald: "#047857"
  on-emerald: "#FFFFFF"
  emerald-tint: "#ECFDF5"
  on-emerald-tint: "#065F46"
  amber: "#B45309"
  on-amber: "#FFFFFF"
  amber-tint: "#FFFBEB"
  on-amber-tint: "#92400E"
  crimson: "#B91C1C"
  on-crimson: "#FFFFFF"
  crimson-tint: "#FEF2F2"
  on-crimson-tint: "#991B1B"
  light:
    primary: "#1D4ED8"
    on-primary: "#FFFFFF"
    primary-container: "#EFF6FF"
    on-primary-container: "#1E3A8A"
    secondary: "#475569"
    on-secondary: "#FFFFFF"
    secondary-container: "#E2E8F0"
    on-secondary-container: "#1E293B"
    background: "#F8FAFC"
    on-background: "#0F172A"
    surface: "#F8FAFC"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F1F5F9"
    surface-container: "#E2E8F0"
    surface-container-high: "#CBD5E1"
    on-surface: "#0F172A"
    on-surface-variant: "#475569"
    outline: "#627188"
    outline-variant: "#E2E8F0"
    error: "#B91C1C"
    on-error: "#FFFFFF"
    error-container: "#FEF2F2"
    on-error-container: "#991B1B"
  dark:
    primary: "#60A5FA"
    on-primary: "#0F172A"
    primary-container: "#1E3A8A"
    on-primary-container: "#DBEAFE"
    secondary: "#94A3B8"
    on-secondary: "#0F172A"
    secondary-container: "#1E293B"
    on-secondary-container: "#E2E8F0"
    background: "#0B0F17"
    on-background: "#F8FAFC"
    surface: "#0B0F17"
    surface-container-lowest: "#111827"
    surface-container-low: "#0F1623"
    surface-container: "#1E293B"
    surface-container-high: "#263242"
    on-surface: "#F8FAFC"
    on-surface-variant: "#94A3B8"
    outline: "#707F94"
    outline-variant: "#1F2937"
    error: "#F87171"
    on-error: "#450A0A"
    error-container: "#7F1D1D"
    on-error-container: "#FEE2E2"
```

## Typography

All interface copy uses **Geist** for crisp geometric-grotesque legibility at dense control-plane scales, paired with **Geist Mono** (`font-variant-numeric: tabular-nums`) for project codes, KPI counts, ISO dates, currency totals, cryptographic lease timers, and secret strings.

All icons are inline Lucide-style `<svg>` line icons (`stroke-width="1.75"`, `stroke-linecap="round"`, `stroke-linejoin="round"`) with zero external icon font CDN dependencies.

```yaml
typography:
  headline-lg:
    fontFamily: "Geist"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Geist"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.3px
  headline-sm:
    fontFamily: "Geist"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.15px
  title-md:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
  body-md:
    fontFamily: "Geist"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
  body-sm:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
  label-lg:
    fontFamily: "Geist"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
  label-md:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  label-sm:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-lg:
    fontFamily: "Geist Mono"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
  mono-md:
    fontFamily: "Geist Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
  mono-sm:
    fontFamily: "Geist Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
```

## Layout & Spacing

The primary authenticated shell uses a fixed **236px** dark-slate left navigation sidebar paired with a fluid main workspace (`min-h-screen`), sticky **56px** top control header, and responsive 12-column CSS Grid content area. Master-detail workspaces (Projects, Technical Assets) split into a fixed **310px** searchable list column and a fluid detail editor pane.

All spacing adheres to a strict **4px / 8px** base grid: dense form controls and list rows use `8px`–`12px` internal padding, cards use `16px`–`20px` padding, and top-level grid sections use `16px`–`24px` gutters.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 20px
  section: 24px
  page-margin: 24px
```

## Elevation & Depth

DevVault uses **Crisp Hairline Borders & Tonal Surfaces** rather than heavy drop shadows. Elevated cards sit on `surface-container-lowest` (`#FFFFFF` light / `#161D26` dark) with a `1px` border in `outline-variant` (`#E2E8F0` light / `#263242` dark). Subtle `0 1px 2px rgba(15, 23, 42, 0.04)` shadows are reserved for floating modals, command palettes, and dropdown menus.

## Shapes

Corners are crisp and engineered—never overly pill-like on containers. Cards and panels use `8px` (`DEFAULT`), form inputs and buttons use `6px` (`sm`), and status badges/pills use `9999px` (`full`) or `4px` (`xs`) for monospace code chips.

```yaml
rounded:
  xs: 4px
  sm: 6px
  DEFAULT: 8px
  md: 10px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are immediate and mechanical. Button hovers, tab switches, and row selections settle within `100ms` (`ease-out`). Collapsible panels and drawers transition smoothly in `180ms`. Nothing loops or bounces purely for decoration.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Copy is **direct, technical, and operational**. Labels use sentence case (`Technical assets`, `Tasks and documents`, `Lock and sign out`), except for status badges and monospace codes (`OPEN`, `IN PROGRESS`, `COMPLETE`, `AES-256-GCM`, `TOTP`). Action buttons always name the exact outcome (`Save project`, `Upload file`, `Verify & unlock`, `Revoke session`). All dates use ISO `YYYY-MM-DD`, numbers use `tabular-nums`, and sensitive secrets are masked by default with explicit reveal timers.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
