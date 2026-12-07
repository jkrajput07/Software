"""Restore a trusted, authenticated DevVault archive after a verified safety copy."""
import argparse
from getpass import getpass
import os
from pathlib import Path
import subprocess
import sys
import shutil
from concurrent.futures import ThreadPoolExecutor

from alembic.config import Config
from alembic.script import ScriptDirectory
from psycopg import connect

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from scripts.backup import archive, read_archive, COUNTED_TABLES


def restore(path,phrase,password,destination,confirmation,port=5432):
    manifest=read_archive(path,phrase)
    database=manifest["database"]
    if confirmation!="RESTORE "+database:
        raise ValueError("Restore confirmation does not match the target")
    config=Config()
    config.set_main_option("script_location",str(ROOT/"backend/migrations"))
    head=ScriptDirectory.from_config(config).get_current_head()
    if manifest.get("schema_revision",head)!=head:
        raise ValueError("Archive revision differs from this build")
    counts=manifest.get("records",{})
    if not isinstance(counts,dict) or any(k not in COUNTED_TABLES or type(v)!=int or v<0 for k,v in counts.items()):
        raise ValueError("Invalid archive record counts")
    role=database+"_owner"
    runtime=database+"_app"
    with connect(host="127.0.0.1",port=port,user="devvault_migrator",password=password,dbname=database) as guard:
        guard.execute(f"SET LOCAL ROLE {role}")
        if not guard.execute("SELECT pg_try_advisory_xact_lock(826249306)").fetchone()[0]:
            raise RuntimeError("Stop the DevVault server before restoring")
        guard.execute("SELECT pg_advisory_xact_lock(826249302)")
        if guard.execute("SELECT version_num FROM devvault.alembic_version").fetchone()!=(head,):
            raise ValueError("Target schema revision differs from this build")
        # Release the read lock on alembic_version before the separate restore transaction.
        # The advisory lock must survive that commit.
        guard.execute("SELECT pg_advisory_lock(826249306)")
        guard.execute("SELECT pg_advisory_lock(826249302)")
        guard.commit()
        safety=archive(database,port,password,destination,phrase)
        read_archive(safety,phrase)
        suffix=f"""
            GRANT USAGE ON SCHEMA devvault TO {runtime};
            GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA devvault TO {runtime};
            REVOKE ALL ON devvault.alembic_version FROM {runtime};
            ALTER DEFAULT PRIVILEGES IN SCHEMA devvault GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO {runtime};
            DO $$ BEGIN
                IF (SELECT version_num FROM devvault.alembic_version) IS DISTINCT FROM '{head}'
                   OR EXISTS(SELECT FROM devvault.auth_session) THEN
                    RAISE EXCEPTION 'Restored schema or session state is invalid';
                END IF;
            END $$;
            INSERT INTO devvault.auth_event(action) VALUES('database_restored');
        """
        for table,count in counts.items():
            suffix+=f"""DO $$ BEGIN IF (SELECT count(*) FROM devvault.{table}) <> {count}
                THEN RAISE EXCEPTION 'Restored record count mismatch'; END IF; END $$;\n"""
        command=["psql","-X","-w","--set","ON_ERROR_STOP=1","-f","-",
                 "-h","127.0.0.1","-p",str(port),"-U","devvault_migrator","-d",database]
        with subprocess.Popen(command,stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                              env=dict(os.environ,PGPASSWORD=password)) as sql, subprocess.Popen(
            ["pg_restore","--clean","--if-exists","--no-owner","--no-acl","--file=-"],stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,stderr=subprocess.DEVNULL) as render:
            def decrypt():
                with render.stdin:
                    if read_archive(path,phrase,render.stdin)!=manifest:
                        raise ValueError("Archive changed after preview")
            try:
                sql.stdin.write(f"BEGIN; SET LOCAL ROLE {role};\n".encode())
                with ThreadPoolExecutor(max_workers=1) as worker:
                    job=worker.submit(decrypt)
                    try:
                        shutil.copyfileobj(render.stdout,sql.stdin,1024*1024)
                    except BaseException:
                        render.kill()
                        raise
                    job.result()
                if render.wait()!=0:
                    raise RuntimeError("PostgreSQL could not decode this archive")
                sql.stdin.write(b"\n"+suffix.encode()+b"\nCOMMIT;\n")
                sql.stdin.close()
                if sql.wait()!=0:
                    raise RuntimeError("PostgreSQL rejected the restore transaction")
            except BaseException:
                if render.poll() is None:
                    render.kill()
                if sql.poll() is None:
                    sql.kill()
                raise
        return safety


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("archive",type=Path)
    parser.add_argument("--destination",type=Path,default=Path.home()/"DevVault Backups")
    args=parser.parse_args()
    phrase=getpass("Backup passphrase: ")
    manifest=read_archive(args.archive,phrase)
    database=manifest["database"]
    print(f"Replace {database} with the archive from {manifest['created']} ({manifest['size']} dump bytes).")
    if "schema_revision" in manifest:
        print("Schema revision",manifest["schema_revision"])
        for table,count in manifest.get("records",{}).items():
            print(table,count)
    confirmation=input(f"Enter RESTORE {database} to continue: ")
    if confirmation!="RESTORE "+database:
        raise SystemExit("Restore cancelled.")
    safety=restore(args.archive,phrase,getpass("devvault_migrator password: "),args.destination,confirmation)
    print(f"Restore verified. Pre-restore backup: {safety}")


if __name__=="__main__":
    main()
