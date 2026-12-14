# OpsVault — Enterprise Local Operations & Asset Control Center

100% offline-capable local operations, asset registry, and AES-256-GCM encrypted credential control center built with **Next.js (App Router + TypeScript)**, **Tailwind CSS**, and **SQLite** (**Drizzle ORM** + Node.js built-in `node:sqlite`).

## Phase 1 Capabilities

- **SQLite Schema & AES-256-GCM Encryption at Rest**:
  - Relational schema covering `websites`, `software`, `data_entries`, `passwords`, `custom_fields`, `vault_config`, `recovery_codes`, `sessions`, and `audit_logs`.
  - Envelope encryption (`scrypt` + `HKDF-SHA256` → KEK → wraps random 256-bit DEK; DEK encrypts secrets using `AES-256-GCM` with per-record AAD).
  - Unwrapped DEK stays strictly in server RAM during active sessions and is zeroed on lock, logout, or timeout.
- **MFA Login System & Session Auto-Lock**:
  - First-run setup wizard (`/setup`): Master Password, locally generated TOTP QR code (Google Authenticator / Authy compatible), and 10 single-use offline backup recovery codes.
  - Two-stage returning login (`/login`): Master Password → 6-digit TOTP or backup recovery code.
  - Client + server-enforced inactivity auto-lock (`5m`, `15m`, `30m`, `60m`) + instant lock (`Ctrl+Shift+L`).
- **Enterprise UI Shell**:
  - Linear/Vercel-inspired Dark/Light interface with locally bundled Inter & JetBrains Mono fonts (zero external CDN requests).
  - Collapsible left sidebar (`Ctrl+B`): Dashboard, Websites, Software, Data Entry, Password Vault.
  - Global `Ctrl+K` command & search palette and live Dashboard KPI cards.

## Quick Start (Offline)

Requires **Node.js >= 22.5** (verified on Node v26.2.0).

```bash
# Development server (localhost only)
npm run dev

# Production build & start
npm run build
npm run start

# Run automated test suite
npm test
```

Open `http://127.0.0.1:3000` in your browser. On first launch, you will be routed to `/setup` to initialize your vault and pair your authenticator app.
