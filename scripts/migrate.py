"""Apply migrations locally, checking the test database before the development database."""
from getpass import getpass
from pathlib import Path
from uuid import uuid4
import os

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import URL, create_engine, text


def main():
    os.chdir(Path(__file__).resolve().parents[1])
    config = Config("alembic.ini")
    head = ScriptDirectory.from_config(config).get_current_head()
    password = None if os.environ.get("PGPASSFILE") else getpass("devvault_migrator password: ")
    port = int(os.environ.get("DEVVAULT_DB_PORT", "5432"))
    if not 1 <= port <= 65535:
        raise SystemExit("Invalid local database port")
    for name in ("devvault_test", "devvault"):
        url = URL.create("postgresql+psycopg", username="devvault_migrator",
                         password=password, host="127.0.0.1", port=port, database=name)
        config.attributes["migration_url"] = url
        command.upgrade(config, "head")
        engine = create_engine(url, hide_parameters=True)
        try:
            with engine.connect() as connection:
                owner = {"devvault_test": "devvault_test_owner", "devvault": "devvault_owner"}[name]
                connection.execute(text(f"SET LOCAL ROLE {owner}"))
                version = connection.scalar(text("SELECT version_num FROM devvault.alembic_version"))
                if not head or version != head:
                    raise RuntimeError("Migration revision mismatch")
                if name == "devvault_test":
                    project = connection.scalar(text(
                        "INSERT INTO devvault.project(code,name) VALUES (:code,'Migration check') RETURNING id"
                    ), {"code": str(uuid4())})
                    tag = connection.scalar(text("INSERT INTO devvault.tag(name) VALUES (:name) RETURNING id"),
                                            {"name": str(uuid4())})
                    connection.execute(text("INSERT INTO devvault.project_tag(project_id,tag_id) VALUES (:p,:t)"),
                                       {"p": project, "t": tag})
                    connection.execute(text("DELETE FROM devvault.project WHERE id=:p"), {"p": project})
                    remaining = connection.scalar(text("SELECT count(*) FROM devvault.project_tag WHERE project_id=:p"),
                                                  {"p": project})
                    if remaining != 0:
                        raise RuntimeError("Project membership cascade failed")
                connection.rollback()
        finally:
            engine.dispose()
        print(f"{name}: verified {head}")


if __name__ == "__main__":
    main()
