"""Authenticated database backup. The backup passphrase is entered locally."""
import argparse
from datetime import datetime, timezone
from getpass import getpass
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
from psycopg import connect
from uuid import uuid4

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from backend.vault_crypto import seal, unseal, wrapping_key

MAGIC=b"DEVVAULT-PG-1\x00"
STREAM_MAGIC=b"DEVVAULT-PG-2\x00"
CHUNK=1024*1024
DATABASES=("devvault","devvault_test")
COUNTED_TABLES=("project","asset","vault_entry","work_item","attachment")


def archive(database,port,password,destination,phrase):
    if database not in DATABASES or len(phrase)<20:
        raise ValueError("Invalid local backup target or passphrase")
    args=["pg_dump","--no-password","--host","127.0.0.1","--port",str(port),
          "--username","devvault_migrator","--dbname",database,"--format=custom",
          "--no-owner","--no-acl","--schema=devvault","--role="+database+"_owner",
          "--exclude-table-data=devvault.auth_session","--exclude-table-data=devvault.factor_change"]
    salt=os.urandom(16)
    key=wrapping_key(phrase,salt)
    destination=Path(destination)
    destination.mkdir(parents=True,exist_ok=True)
    final=destination/(uuid4().hex+".dvb")
    partial=final.with_suffix(".partial")
    try:
        with connect(host="127.0.0.1",port=port,user="devvault_migrator",password=password,dbname=database) as snapshot, partial.open("xb") as handle:
            snapshot.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            snapshot.execute(f"SET LOCAL ROLE {database}_owner")
            snapshot_id=snapshot.execute("SELECT pg_export_snapshot()").fetchone()[0]
            revision=snapshot.execute("SELECT version_num FROM devvault.alembic_version").fetchone()[0]
            counts={}
            for table in COUNTED_TABLES:
                if snapshot.execute("SELECT to_regclass(%s)",("devvault."+table,)).fetchone()[0]:
                    counts[table]=snapshot.execute("SELECT count(*) FROM devvault."+table).fetchone()[0]
            args.extend(["--snapshot",snapshot_id])
            handle.write(STREAM_MAGIC+salt)
            with subprocess.Popen(args,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env=dict(os.environ,PGPASSWORD=password)) as process:
                digest=hashlib.sha256()
                total=index=0
                try:
                    while block:=process.stdout.read(CHUNK):
                        if index==0 and not block.startswith(b"PGDMP"):
                            raise ValueError("Invalid PostgreSQL dump")
                        write_record(handle,key,salt,index,b"D",block)
                        digest.update(block)
                        total+=len(block)
                        index+=1
                    if process.wait()!=0 or total==0:
                        raise RuntimeError("PostgreSQL backup failed")
                finally:
                    if process.poll() is None:
                        process.kill()
                manifest=dict(format=2,database=database,created=datetime.now(timezone.utc).isoformat(),
                              schema_revision=revision,records=counts,size=total,sha256=digest.hexdigest())
                write_record(handle,key,salt,index,b"M",json.dumps(manifest).encode())
            handle.flush()
            os.fsync(handle.fileno())
        partial.replace(final)
    finally:
        partial.unlink(missing_ok=True)
    read_archive(final,phrase)
    with connect(host="127.0.0.1",port=port,user="devvault_migrator",password=password,dbname=database) as conn:
        conn.execute(f"SET LOCAL ROLE {database}_owner")
        if conn.execute("SELECT to_regclass('devvault.auth_event')").fetchone()[0]:
            conn.execute("INSERT INTO devvault.auth_event(action) VALUES('database_backup_verified')")
    return final


def write_record(handle,key,salt,index,kind,data):
    blob=seal(key,data,STREAM_MAGIC+salt+index.to_bytes(8,"big")+kind)
    handle.write(kind+len(blob).to_bytes(4,"big")+blob)


def read_archive(path,phrase,sink=None):
    with Path(path).open("rb") as handle:
        marker=handle.read(len(STREAM_MAGIC))
        if marker==MAGIC:
            manifest,dump=read_legacy(path,phrase)
            if sink:
                sink.write(dump)
            return manifest
        if marker!=STREAM_MAGIC:
            raise ValueError("Unrecognized archive")
        salt=handle.read(16)
        key=wrapping_key(phrase,salt)
        digest=hashlib.sha256()
        total=index=0
        while True:
            header=handle.read(5)
            kind=header[:1]
            size=int.from_bytes(header[1:],"big")
            if len(header)!=5 or kind not in (b"D",b"M") or not 28<=size<=CHUNK+28:
                raise ValueError("Archive record missing or malformed")
            blob=handle.read(size)
            if len(blob)!=size:
                raise ValueError("Truncated archive")
            clear=unseal(key,blob,STREAM_MAGIC+salt+index.to_bytes(8,"big")+kind)
            if kind==b"M":
                manifest=json.loads(clear)
                if (not total or handle.read(1) or manifest.get("format")!=2 or manifest.get("database") not in DATABASES
                    or total!=manifest.get("size") or digest.hexdigest()!=manifest.get("sha256")):
                    raise ValueError("Archive manifest verification failed")
                return manifest
            if not index and not clear.startswith(b"PGDMP"):
                raise ValueError("Invalid PostgreSQL dump")
            if sink:
                sink.write(clear)
            digest.update(clear)
            total+=len(clear)
            index+=1


def inspect(path,phrase):
    buffer=io.BytesIO()
    manifest=read_archive(path,phrase,buffer)
    return manifest,buffer.getvalue()


def read_legacy(path,phrase):
    data=Path(path).read_bytes()
    if not data.startswith(MAGIC):
        raise ValueError("Unrecognized archive")
    prefix=len(MAGIC)
    salt=data[prefix:prefix+16]
    clear=unseal(wrapping_key(phrase,salt),data[prefix+16:],MAGIC+salt)
    size=int.from_bytes(clear[:4],"big")
    if not 0<size<=4096:
        raise ValueError("Invalid archive header")
    manifest=json.loads(clear[4:4+size])
    dump=clear[4+size:]
    if (manifest["format"]!=1 or manifest["database"] not in DATABASES or not dump.startswith(b"PGDMP")
        or len(dump)!=manifest["size"] or hashlib.sha256(dump).hexdigest()!=manifest["sha256"]):
        raise ValueError("Invalid archive contents")
    return manifest,dump


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--database",choices=DATABASES,default="devvault")
    parser.add_argument("--destination",type=Path,default=Path.home()/"DevVault Backups")
    parser.add_argument("--inspect",type=Path)
    args=parser.parse_args()
    phrase=getpass("Separate backup passphrase: ")
    if args.inspect:
        manifest=read_archive(args.inspect,phrase)
        print(json.dumps(manifest,indent=2))
        return
    if len(phrase)<20 or phrase!=getpass("Confirm backup passphrase: "):
        raise SystemExit("Use a matching backup passphrase of at least 20 characters.")
    print(archive(args.database,5432,getpass("devvault_migrator password: "),args.destination,phrase))


if __name__=="__main__":
    main()
