import json
import os
import re
import sys
from pathlib import Path

import psycopg
from psycopg import sql

sys.stdin.reconfigure(encoding="utf-8")
DDL = Path(__file__).with_name("postgres.sql").read_text()
TABLES = re.findall(r"CREATE TABLE IF NOT EXISTS (\w+)", DDL)
FLAGS = {"totp_enabled", "setup_completed", "is_confidential", "favorite", "is_encrypted", "is_latest"}


def snapshot(db):
    result = {}
    for table in TABLES:
        if table == "sessions":
            continue
        cur = db.execute(sql.SQL("SELECT * FROM {} ORDER BY id").format(sql.Identifier(table)))
        names = [col.name for col in cur.description]
        result[table] = [dict(zip(names, row)) for row in cur]
    return result


def replace(db, data, importing):
    if set(data) != set(TABLES) - {"sessions"}:
        raise ValueError("Unexpected table set")
    names = sql.SQL(",").join(map(sql.Identifier, TABLES))
    db.execute(sql.SQL("LOCK TABLE {} IN ACCESS EXCLUSIVE MODE").format(names))
    if importing:
        for table in TABLES:
            if db.execute(sql.SQL("SELECT 1 FROM {} LIMIT 1").format(sql.Identifier(table))).fetchone():
                raise ValueError("Destination is not empty")
    else:
        db.execute(sql.SQL("TRUNCATE {}").format(names))
    for table in TABLES:
        rows = data.get(table, [])
        if not rows:
            continue
        keys = list(rows[0])
        statement = sql.SQL("INSERT INTO {} ({}) VALUES ({})").format(
            sql.Identifier(table), sql.SQL(",").join(map(sql.Identifier, keys)),
            sql.SQL(",").join(sql.Placeholder() for _ in keys))
        with db.cursor() as cur:
            cur.executemany(statement, [[row[key] for key in keys] for row in rows])
    if snapshot(db) != data:
        raise ValueError("Verification failed")
    return sum(map(len, data.values()))


def execute(db, req):
    op = req["op"]
    if op == "reset_test" and db.info.dbname == "opsvault_test" and os.getenv("VAULT_PG_TEST") == "1":
        with db.transaction():
            db.execute("DROP SCHEMA IF EXISTS vault_integration CASCADE")
            db.execute("CREATE SCHEMA vault_integration")
            db.execute(DDL)
        return []
    if op == "batch":
        with db.transaction():
            db.execute("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE")
            for query in req["queries"]:
                rows = execute(db, dict(query, op="query"))
                if query.get("required") and not rows:
                    raise ValueError("Stale state")
        return []
    if op == "query":
        query = re.sub(r"\$(\d+)", r"%(\1)s", req["sql"].replace("%", "%%"))
        params = {str(i): v for i, v in enumerate(req["params"], 1)}
        cur = db.execute(query, params or None)
        return cur.fetchall() if cur.description else []
    with db.transaction():
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        if op in ("migrate", "import"):
            db.execute(DDL)
            if op == "migrate":
                return []
        if op in ("import", "legacy"):
            for rows in req["data"].values():
                for row in rows:
                    for key in FLAGS.intersection(row):
                        if row[key] not in (0, 1):
                            raise ValueError("Invalid flag")
                        row[key] = bool(row[key])
        if op == "export":
            return snapshot(db)
        if op in ("restore", "import", "legacy"):
            return replace(db, req["data"], op == "import")
        raise ValueError("Unknown command")


conninfo = os.environ.get("DATABASE_URL")
if not conninfo and (not os.environ.get("PGHOST") or not os.environ.get("PGDATABASE")):
    sys.exit("PostgreSQL configuration required (set DATABASE_URL or PGHOST/PGDATABASE)")
with psycopg.connect(conninfo or "", autocommit=True, connect_timeout=10) as conn:
    conn.execute("SET statement_timeout = 30000")
    conn.execute("SET lock_timeout = 5000")
    if os.getenv("VAULT_PG_TEST") == "1":
        if conn.info.dbname != "opsvault_test":
            sys.exit("Test database required")
        conn.execute("SET search_path TO vault_integration")
    for line in sys.stdin:
        try:
            response = json.dumps({"result": execute(conn, json.loads(line))}, allow_nan=False)
        except Exception as exc:
            response = json.dumps({"error": getattr(exc, "sqlstate", None) or type(exc).__name__})
        print(response, flush=True)
