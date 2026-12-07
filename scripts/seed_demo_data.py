"""Non-destructively seed synthetic demo data into the configured local DevVault database."""
import getpass
import hashlib
import json
import os
from pathlib import Path
import sys
from uuid import uuid4

from sqlalchemy import text

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv
from backend.db import database


def main():
    load_dotenv()
    if not os.getenv("DEVVAULT_DB_PASSWORD"):
        user = os.getenv("DEVVAULT_DB_USER", "devvault_app")
        os.environ["DEVVAULT_DB_PASSWORD"] = getpass.getpass(f"{user} password: ")

    projects_data = [
        (
            "TRACK", "Issue tracker", "Web app", "Active", True,
            ["internal", "react", "postgres"],
            {
                "Frontend": "React 19 + TypeScript + Vite",
                "Backend": "Python 3.12 + FastAPI",
                "APIs": "REST + OpenAPI 3.1",
                "Authentication": "Argon2id + 2FA TOTP",
                "Database": "PostgreSQL 16",
                "Cache": "Redis 7.2",
                "CI/CD": "GitHub Actions",
                "Docker": "ghcr.io/devvault/track:latest",
                "Production URL": "https://track.example.test",
                "Build command": "npm run build",
                "Run command": "start.bat",
                "Test command": "pytest -q",
                "Cost": "420.00",
                "Currency": "USD",
                "custom_fields": [
                    {"label": "Budget", "kind": "number", "options": [], "value": 15000},
                    {"label": "Launch Target", "kind": "date", "options": [], "value": "2026-12-30"},
                    {"label": "Criticality", "kind": "dropdown", "options": ["Tier 1", "Tier 2"], "value": "Tier 1"},
                ],
            },
        ),
        (
            "ERP-01", "SAP S/4HANA Finance Bridge", "SAP/ERP", "Active", True,
            ["sap", "odata", "finance"],
            {"System": "S4H", "Release": "2023", "Client": "100", "OData": "ZFI_LEDGER_SRV", "Cost": "8450", "Currency": "INR"},
        ),
        (
            "AIML-2", "Log Anomaly Detector", "AI/ML", "Planned", True,
            ["ml", "python"],
            {"Model": "IsolationForest", "Architecture": "Scikit-learn Pipeline", "Precision": "0.94", "Recall": "0.91", "F1": "0.925"},
        ),
        (
            "AUTH-1", "SSO Identity Gateway", "API", "Maintenance", False,
            ["security", "oidc"],
            {"Authentication": "OIDC + TOTP", "API version": "v2", "Rate limits": "120 req/min"},
        ),
        (
            "DOCS-4", "Internal Runbook Portal", "Website", "Active", False,
            ["docs", "internal"],
            {"Domain": "docs.example.test", "Hosting": "Nginx", "SSL": "Let's Encrypt"},
        ),
    ]

    assets_data = [
        ("technology", "React 19", {"category": "Frontend", "declared_version": "19.x", "resolved_version": "19.1.0", "support_status": "LTS"}),
        ("technology", "FastAPI", {"category": "Backend", "declared_version": ">=0.120", "support_status": "Active"}),
        ("technology", "PostgreSQL 16", {"category": "Database", "declared_version": "16.x", "resolved_version": "16.4", "support_status": "LTS"}),
        ("platform", "GitHub Enterprise", {"provider": "GitHub", "plan": "Team", "cost": "48.00", "currency": "USD", "renewal_date": "2026-12-20", "mfa_status": "Enabled"}),
        ("platform", "Cloudflare Pro", {"provider": "Cloudflare", "plan": "Pro", "cost": "20.00", "currency": "USD", "renewal_date": "2026-12-28", "mfa_status": "Enabled"}),
        ("email", "ops@example.test", {"address": "ops@example.test", "provider": "Fastmail", "purpose": "Infrastructure alerts", "mfa_status": "Enabled"}),
        ("database", "prod-pg-16-primary", {"engine": "PostgreSQL", "version": "16.4", "host": "127.0.0.1", "port": "5432", "environment": "Production", "next_backup": "2026-12-12"}),
        ("domain", "devvault.example.test", {"domain": "devvault.example.test", "registrar": "Cloudflare", "expiry": "2026-12-22", "ssl_expiry": "2026-12-16", "auto_renew": "Yes"}),
        ("repository", "devvault-core", {"provider": "GitHub", "owner": "devvault-org", "visibility": "private", "languages": "TypeScript", "default_branch": "main", "url": "https://github.com/devvault-org/devvault-core"}),
        ("repository", "infra-terraform", {"provider": "GitHub", "owner": "devvault-org", "visibility": "private", "languages": "HCL", "default_branch": "main"}),
        ("repository", "web-portal", {"provider": "GitHub", "owner": "devvault-org", "visibility": "public", "languages": "TypeScript", "default_branch": "main"}),
    ]

    work_data = [
        ("task", "Rotate AWS IAM root keys", "Generate new IAM access key pair and store encrypted copy in DevVault.", "High", "Open", "2026-12-14", "AUTH-1", 45, 30, [{"label": "Create new IAM access key", "done": True}, {"label": "Store encrypted key in DevVault", "done": True}, {"label": "Deactivate legacy key", "done": False}], {}),
        ("task", "Update TLS certificates", "Renew wildcard TLS certificate and verify chain.", "High", "Open", "2026-12-18", "TRACK", 30, 90, [{"label": "Generate CSR", "done": True}, {"label": "Deploy renewed cert", "done": False}], {}),
        ("task", "Audit FastAPI CSRF middleware", "Verify SameSite=Strict and CSRF token rotation on all mutating routes.", "Normal", "In progress", "2026-12-20", "TRACK", 60, 30, [{"label": "Verify SameSite=Strict", "done": True}, {"label": "Review audit log", "done": False}], {}),
        ("task", "Verify PostgreSQL 16 backup restore", "Run isolated restore rehearsal and verify vault unwrap.", "High", "In progress", "2026-12-15", "ERP-01", 40, 7, [{"label": "Run restore.bat on test DB", "done": True}, {"label": "Verify vault unwrap", "done": True}], {}),
        ("task", "Enforce YubiKey 2FA for admin", "Confirm hardware-backed TOTP enrollment and offline recovery codes.", "Normal", "Complete", "2026-12-05", "AUTH-1", 20, 30, [{"label": "Enroll authenticator", "done": True}], {}),
        ("document", "Production Runbook v1", "# DevVault Runbook\n\n- Run `backup.bat` before upgrades.\n- Keep recovery codes offline.", "Normal", "Complete", None, "DOCS-4", None, None, [], {}),
        ("maintenance", "Monthly dependency security audit", "Review pip-audit and npm audit lockfile reports.", "Normal", "Open", "2026-12-25", "TRACK", 30, 30, [{"label": "Run pip-audit", "done": False}, {"label": "Run npm audit", "done": False}], {}),
        ("deployment", "Release v0.9.5-rc1", "Local production build verification.", "Normal", "Complete", "2026-12-06", "TRACK", None, None, [], {"version": "0.9.5-rc1", "environment": "Local", "repository": "devvault-core", "branch": "main", "status": "Succeeded"}),
    ]

    with database().begin() as conn:
        project_ids = {}
        for code, name, category, status, favorite, tags, details in projects_data:
            pid = conn.scalar(text("SELECT id FROM devvault.project WHERE code=:c"), {"c": code})
            if not pid:
                pid = conn.scalar(
                    text("""INSERT INTO devvault.project(code,name,category,status,favorite,details)
                            VALUES(:c,:n,:cat,:s,:fav,CAST(:d AS jsonb)) RETURNING id"""),
                    {"c": code, "n": name, "cat": category, "s": status, "fav": favorite, "d": json.dumps(details)},
                )
                for tag in tags:
                    conn.execute(text("INSERT INTO devvault.tag(name) VALUES(:t) ON CONFLICT(name) DO NOTHING"), {"t": tag})
                    conn.execute(
                        text("""INSERT INTO devvault.project_tag(project_id,tag_id)
                                SELECT :pid,id FROM devvault.tag WHERE name=:t ON CONFLICT DO NOTHING"""),
                        {"pid": pid, "t": tag},
                    )
                conn.execute(
                    text("""INSERT INTO devvault.project_version(project_id,revision,snapshot)
                            SELECT id,revision,to_jsonb(p) FROM devvault.project p WHERE id=:id"""),
                    {"id": pid},
                )
            project_ids[code] = pid

        for kind, name, details in assets_data:
            aid = conn.scalar(text("SELECT id FROM devvault.asset WHERE kind=:k AND name=:n"), {"k": kind, "n": name})
            if not aid:
                aid = conn.scalar(
                    text("""INSERT INTO devvault.asset(kind,name,details)
                            VALUES(:k,:n,CAST(:d AS jsonb)) RETURNING id"""),
                    {"k": kind, "n": name, "d": json.dumps(details)},
                )
            for code in ("TRACK", "AUTH-1"):
                conn.execute(
                    text("INSERT INTO devvault.project_asset(project_id,asset_id) VALUES(:p,:a) ON CONFLICT DO NOTHING"),
                    {"p": project_ids[code], "a": aid},
                )

        for kind, title, body, priority, status, due, pcode, effort, rec, checklist, deployment in work_data:
            exists = conn.scalar(text("SELECT id FROM devvault.work_item WHERE kind=:k AND title=:t"), {"k": kind, "t": title})
            if not exists:
                wid = conn.scalar(
                    text("""INSERT INTO devvault.work_item(kind,title,body,priority,status,due_date,project_id,effort_minutes,recurrence_days,checklist,deployment)
                            VALUES(:k,:t,:b,:pr,:st,:due,:pid,:ef,:rec,CAST(:chk AS jsonb),CAST(:dep AS jsonb)) RETURNING id"""),
                    {
                        "k": kind, "t": title, "b": body, "pr": priority, "st": status, "due": due,
                        "pid": project_ids.get(pcode), "ef": effort, "rec": rec,
                        "chk": json.dumps(checklist), "dep": json.dumps(deployment),
                    },
                )
                if kind == "document":
                    conn.execute(
                        text("INSERT INTO devvault.document_version(item_id,revision,title,body) VALUES(:id,1,:t,:b)"),
                        {"id": wid, "t": title, "b": body},
                    )

        sample_file = b"DevVault synthetic architecture checklist and backup verification notes.\n"
        if not conn.scalar(text("SELECT id FROM devvault.attachment WHERE filename='demo-runbook-notes.txt'")):
            conn.execute(
                text("""INSERT INTO devvault.attachment(id,project_id,filename,byte_count,sha256,encrypted,content)
                        VALUES(:id,:pid,'demo-runbook-notes.txt',:len,:sha,false,:content)"""),
                {"id": uuid4(), "pid": project_ids["TRACK"], "len": len(sample_file), "sha": hashlib.sha256(sample_file).digest(), "content": sample_file},
            )

    print("Demo data seeded successfully (existing records were preserved).")


if __name__ == "__main__":
    main()
