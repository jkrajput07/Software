"""Run as a dedicated migration login with SET ROLE rights on the target owner."""
import os

from alembic import context
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

url = make_url(context.config.attributes.get("migration_url") or os.environ["DEVVAULT_MIGRATION_URL"])
if (url.drivername != "postgresql+psycopg" or url.host not in {"127.0.0.1", "::1"}
        or url.database not in {"devvault", "devvault_test"} or url.query):
    raise ValueError("Migration target must be a local DevVault database")
engine = create_engine(url, poolclass=NullPool, hide_parameters=True)
with engine.begin() as connection:
    role = {"devvault": "devvault_owner", "devvault_test": "devvault_test_owner"}[url.database]
    connection.execute(text(f"SET LOCAL ROLE {role}"))
    app_role = {"devvault": "devvault_app", "devvault_test": "devvault_test_app"}[url.database]
    connection.execute(text("SELECT pg_advisory_xact_lock(826249302)"))
    connection.execute(text(f"CREATE SCHEMA IF NOT EXISTS devvault AUTHORIZATION {role}"))
    owner = connection.scalar(text(
        "SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname='devvault'"
    ))
    if owner != role:
        raise RuntimeError("DevVault schema has an unexpected owner")
    connection.execute(text(f"REVOKE ALL ON DATABASE {url.database} FROM PUBLIC"))
    connection.execute(text(f"GRANT CONNECT ON DATABASE {url.database} TO {app_role}"))
    connection.execute(text("REVOKE ALL ON SCHEMA public FROM PUBLIC"))
    connection.execute(text(f"GRANT USAGE ON SCHEMA devvault TO {app_role}"))
    connection.execute(text(f"ALTER DEFAULT PRIVILEGES IN SCHEMA devvault "
                            f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {app_role}"))
    context.configure(connection=connection, version_table_schema="devvault")
    with context.begin_transaction():
        context.run_migrations()
    connection.execute(text(f"REVOKE ALL ON devvault.alembic_version FROM {app_role}"))
