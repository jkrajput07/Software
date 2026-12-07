# Unreleased

Started local PostgreSQL provisioning, validated connection configuration and the API health endpoint.

Added the first relational migration, a backend dependency lockfile and configuration tests.

Migration now initializes a missing application schema before Alembic records revisions and protects the version table from runtime writes.

Added same-origin React build, Windows lifecycle scripts, local owner enrollment, MFA authentication and a session-bound encrypted vault. Added Windows/PostgreSQL integration and cryptography checks. Development build only.

Added project forms and history, linked technical assets, repository manifest preview, task/document API, dashboard counts, title search, project CSV and encrypted database archives. Added password generation and local reuse checking. Fixed recovery-code validation when the original DPAPI key is unavailable. Added Edge and isolated restore verification.

Added credential metadata and reminders, optional offline recovery, MFA replacement and session revocation, catalog/tasks/security/dashboard screens, reviewed GitHub metadata snapshots, protected attachments, transactional restore, scheduled-backup configuration and PDF/Excel reports.

Fixed Windows manifest scanner handle management. Added ten additional manifest parser tests and local scan regression. Added browser vault recovery and encrypted field editing, Files UI, configurable idle timeout, MFA replacement UI, project relationship controls, maintenance/deployment records, recurring tasks, checklists and analytics.

Integrated Tailwind, schema-validated React Hook Form search, TanStack Query/Table and lazy-loaded Recharts dashboard. Added persistent dependency reviews, project integration sections, fourteen manifest readers, streaming v2 backups, schema-compatible v1 recovery, scoped backup history and checks for memory use and archive tampering.


Added backend validation for project category and common detail fields (URLs, ISO dates, currency, cost, record counts, and AI/ML metrics). Expanded Edge browser regression for vault key rotation and Security settings, plus validation and multi-framework repository scanner test suites.


Redesigned the frontend shell and dashboard into a responsive Control Center theme with grouped dark sidebar navigation, KPI tiles, multi-column widget cards, improved Windows typography, and dark/light modes (verified with Edge/Playwright and WCAG 2.1 AA checks).


Implemented the full Stitch DevVault Control Center UI across all modules (Auth, Dashboard, Projects, Technical Assets, Tasks & Documents Kanban, Protected Files, Encrypted Vault, and Security Center) with full WCAG 2.1 AA and mobile responsiveness verification. Also updated `.venv/pyvenv.cfg` after the local Python 3.12 runtime path update.


Completed multi-viewport Light/Dark UI polish audit: resolved Projects grid overflow across desktop/tablet/mobile, upgraded Dark Mode contrast to pass WCAG 2.1 AA across all 8 screens, unified Files header/size formatting, and added a local DevVault shield SVG favicon.


Refactored frontend styling into a centralized Design System (`frontend/src/theme.css` + modular `frontend/src/style.css`) with Light/Dark WCAG 2.2 AA tokens, 4px/8px spacing, `prefers-reduced-motion` motion tokens, `:where()` hover specificity fix, 24px minimum target sizing, wrapped Project linked-section tabs, interactive Recharts tooltips in `TrendChart.tsx`, and aligned `GithubImport.tsx` and `Button` components. Verified 0 findings across 45 screen/viewport/theme checks (`1280x720`, `1440x900`, `1920x1080`, `768x1024`, `390x844`).
