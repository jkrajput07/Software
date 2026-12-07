"""One explicitly selected PostgreSQL target from the local allowlist."""
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
from uuid import UUID
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import text
import psycopg
from .db import database
from .auth import audit
from .vault import context,unlocked
from .vault_crypto import unseal

router=APIRouter(prefix="/api/v1/assets/database")
ALLOWLIST=Path(os.environ.get("DEVVAULT_PROCESS_DIR",Path(__file__).resolve().parents[1]/".runtime"))/"database-targets.json"


def target(details,allowed):
    host=details.get("host","").lower()
    database_name=details.get("database","")
    user=details.get("username","")
    port=int(details.get("port",5432))
    if (details.get("engine","").lower() not in ("postgres","postgresql") or
        not re.fullmatch(r"[a-zA-Z0-9_.-]{1,63}",database_name) or
        not re.fullmatch(r"[a-zA-Z0-9_.-]{1,63}",user) or user in ("postgres","devvault_migrator") or
        not any(isinstance(item,dict) and (host,port,database_name,user)==
                (item.get("host"),item.get("port"),item.get("database"),item.get("username")) for item in allowed)):
        raise ValueError("Target outside local allowlist")
    if not re.fullmatch(r"[a-z0-9][a-z0-9.-]{0,252}",host):
        raise ValueError("Invalid host")
    addresses=socket.getaddrinfo(host,port,type=socket.SOCK_STREAM)
    if not addresses:
        raise ValueError("Host unavailable")
    ips=[ipaddress.ip_address(address[4][0]) for address in addresses]
    local=host=="127.0.0.1" and all(ip.is_loopback for ip in ips)
    if not local and any(not ip.is_global or ip.is_multicast for ip in ips):
        raise ValueError("Host resolves to a restricted address")
    return dict(host=host,hostaddr=str(ips[0]),port=port,dbname=database_name,user=user,
                sslmode="disable" if local else "verify-full",connect_timeout=3,
                options="-c default_transaction_read_only=on -c statement_timeout=3000")


class Probe(BaseModel):
    credential_id:UUID


@router.post("/{asset_id}/connection-test")
def probe(asset_id:UUID,body:Probe,request:Request):
    with database().begin() as conn:
        key=unlocked(conn,request,True)
        row=conn.execute(text("""SELECT a.details,v.payload FROM devvault.asset a
            JOIN devvault.asset_credential c ON c.asset_id=a.id JOIN devvault.vault_entry v ON v.id=c.entry_id
            WHERE a.id=:asset AND a.kind='database' AND v.id=:entry AND NOT v.archived"""),
            {"asset":asset_id,"entry":body.credential_id}).first()
        if not row:
            raise HTTPException(404,"Linked database credential unavailable")
        try:
            options=target(row.details,json.loads(ALLOWLIST.read_text(encoding="utf8")))
        except (ValueError,TypeError,OSError):
            raise HTTPException(403,"Target must match the local database allowlist") from None
        fields=json.loads(unseal(key,row.payload,context(body.credential_id)))
        password=fields.get("password") or fields.get("secret")
        if not password:
            raise HTTPException(422,"Credential requires a password field")
        try:
            with psycopg.connect(**options,password=password) as remote:
                ok=remote.execute("SELECT 1").fetchone()==(1,)
        except psycopg.Error:
            ok=False
        audit(conn,"database_probe_succeeded" if ok else "database_probe_failed")
        return {"connected":ok}
