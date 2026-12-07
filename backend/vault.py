import asyncio
import json
import os
import time
from datetime import date
import secrets
from collections import Counter
from uuid import UUID, uuid4

from cryptography.exceptions import InvalidTag
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from .auth import audit, cookie, digest, limit, session
from .db import database
from .leases import leases
from .vault_crypto import seal, unseal, unwrap, wrap

router = APIRouter(prefix="/api/v1/vault")
# The single server process keeps key material only for short, session-bound leases.


async def expire_leases():
    while True:
        for token, (_, deadline) in list(leases.items()):
            if deadline <= time.monotonic():
                leases.pop(token,None)
        await asyncio.sleep(1)


class Passphrase(BaseModel):
    passphrase: SecretStr = Field(min_length=15,max_length=1024)


class Replacement(Passphrase):
    replacement: SecretStr = Field(min_length=15,max_length=1024)


class Recovery(BaseModel):
    recovery_key: SecretStr = Field(min_length=64,max_length=64)
    replacement: SecretStr = Field(min_length=15,max_length=1024)


class Entry(BaseModel):
    title: str = Field(min_length=1,max_length=200)
    category: str = Field(min_length=1,max_length=80)
    fields: dict[str, SecretStr] = Field(min_length=1,max_length=64)


def authorize(conn, request, recent=False):
    session(conn,request)
    conn.execute(text("SELECT pg_advisory_xact_lock(826249305)"))
    token = digest(request.cookies[cookie])
    if recent and not conn.scalar(text("""SELECT created_at > now()-interval '5 minutes'
        FROM devvault.auth_session WHERE digest=:d"""),{"d":token}):
        raise HTTPException(403,"Sign in again to continue")
    return token


def unlocked(conn,request,recent=False):
    token = authorize(conn,request,recent)
    key,deadline = leases.get(token,(None,0))
    if deadline <= time.monotonic():
        leases.pop(token,None)
        raise HTTPException(423,"Unlock the vault")
    return key


def context(entry_id):
    return b"devvault/entry/v1/" + entry_id.bytes


def encode(key,entry_id,entry):
    data = json.dumps({k:v.get_secret_value() for k,v in entry.fields.items()}).encode()
    if len(data)>1048576:
        raise HTTPException(413,"Secret fields exceed size limit")
    return seal(key,data,context(entry_id))


@router.post("/initialize")
def initialize(body: Passphrase,request: Request):
    with database().begin() as conn:
        authorize(conn,request,True)
        conn.execute(text("SELECT pg_advisory_xact_lock(826249305)"))
        if conn.scalar(text("SELECT EXISTS(SELECT FROM devvault.vault_envelope)")):
            raise HTTPException(409,"Vault already initialized")
        salt,wrapped = wrap(body.passphrase.get_secret_value(),os.urandom(32))
        conn.execute(text("INSERT INTO devvault.vault_envelope(salt,wrapped,version) VALUES(:s,:w,1)"),
                     {"s":salt,"w":wrapped})
        audit(conn,"vault_initialized")
    return {"locked":True}


@router.post("/unlock")
def unlock(body: Passphrase,request: Request):
    with database().begin() as conn:
        limit(conn,"vault_unlock_failed")
        token = authorize(conn,request)
        envelope = conn.execute(text("SELECT salt,wrapped FROM devvault.vault_envelope FOR SHARE")).first()
        if not envelope:
            raise HTTPException(409,"Initialize the vault")
        try:
            key = unwrap(body.passphrase.get_secret_value(), envelope.salt,envelope.wrapped)
        except InvalidTag:
            audit(conn,"vault_unlock_failed")
        else:
            seconds=conn.scalar(text("""SELECT least(300,(SELECT idle_minutes*60 FROM devvault.preferences),
                extract(epoch FROM created_at+interval '8 hours'-clock_timestamp()))
                FROM devvault.auth_session WHERE digest=:d"""),{"d":token})
            leases[token] = (key,time.monotonic()+max(0,float(seconds)))
            audit(conn,"vault_unlocked")
            return {"locked":False}
    raise HTTPException(403,"Passphrase rejected")


@router.post("/lock")
def lock(request: Request):
    with database().begin() as conn:
        leases.pop(authorize(conn,request),None)
        audit(conn,"vault_locked")
    return {"locked":True}


@router.get("/entries")
def entries(request: Request):
    with database().begin() as conn:
        unlocked(conn,request)
        return list(conn.execute(text("""SELECT id,title,category,created_at,modified_at,accessed_at,
                   favorite,archived,tags,expires_on,rotation_days,rotated_on,
                   ARRAY(SELECT project_id FROM devvault.project_credential WHERE entry_id=v.id) AS projects
                   FROM devvault.vault_entry v ORDER BY favorite DESC,title,id""")).mappings())


class Metadata(BaseModel):
    favorite: bool
    archived: bool
    tags: list[str] = Field(max_length=64)
    projects: set[UUID] = Field(max_length=200)
    expires_on: date | None
    rotation_days: int | None = Field(ge=1,le=36500)


@router.put("/entries/{entry_id}/metadata")
def metadata(entry_id:UUID,body:Metadata,request:Request):
    tags = sorted({tag.strip() for tag in body.tags if tag.strip()})
    if any(len(tag)>80 for tag in tags):
        raise HTTPException(422,"Tag exceeds length limit")
    with database().begin() as conn:
        unlocked(conn,request)
        values = body.model_dump(exclude={"projects"})
        values.update(id=entry_id,tags=tags)
        result = conn.execute(text("""UPDATE devvault.vault_entry SET favorite=:favorite,archived=:archived,
            tags=CAST(:tags AS text[]),expires_on=:expires_on,rotation_days=:rotation_days,modified_at=now()
            WHERE id=:id"""),values)
        if not result.rowcount:
            raise HTTPException(404,"Entry unavailable")
        conn.execute(text("DELETE FROM devvault.project_credential WHERE entry_id=:id"),{"id":entry_id})
        if body.projects:
            try:
                conn.execute(text("INSERT INTO devvault.project_credential(entry_id,project_id) VALUES(:id,:project)"),
                             [{"id":entry_id,"project":project} for project in body.projects])
            except IntegrityError:
                raise HTTPException(409,"Linked project unavailable") from None
        audit(conn,"vault_metadata_updated")
    return {"id":entry_id}


@router.get("/reminders")
def reminders(request:Request):
    with database().begin() as conn:
        session(conn,request)
        return list(conn.execute(text("""SELECT id,title,expires_on,rotated_on+rotation_days AS rotation_due
            FROM devvault.vault_entry WHERE NOT archived
            AND least(expires_on,rotated_on+rotation_days)<=CURRENT_DATE+30
            ORDER BY least(expires_on,rotated_on+rotation_days),id""")).mappings())


@router.post("/generate")
def generate(request: Request):
    with database().begin() as conn:
        unlocked(conn,request)
        return {"password":secrets.token_urlsafe(24)}


@router.post("/password-check")
def password_check(request: Request):
    with database().begin() as conn:
        key = unlocked(conn,request,True)
        counts = Counter()
        records = []
        for row in conn.execute(text("SELECT id,category,payload FROM devvault.vault_entry")):
            fields = json.loads(unseal(key,row.payload,context(row.id)))
            value = fields.get("password")
            if value is None and "password" in row.category.casefold():
                value = fields.get("secret")
            if isinstance(value,str):
                fingerprint = digest(value)
                counts[fingerprint] += 1
                records.append((row.id,fingerprint,len(value)<15 or len(set(value))<4))
        audit(conn,"vault_password_check")
        return [{"id":entry_id,"weak":weak,"reused":counts[fp]>1}
                for entry_id,fp,weak in records]


@router.post("/entries")
def create(body: Entry, request: Request):
    with database().begin() as conn:
        key = unlocked(conn,request)
        entry_id = uuid4()
        conn.execute(text("INSERT INTO devvault.vault_entry(id,title,category,payload) VALUES(:i,:t,:c,:p)"),
                     dict(i=entry_id,t=body.title,c=body.category,p=encode(key,entry_id,body)))
        audit(conn,"vault_entry_created")
    return {"id":entry_id}


@router.post("/entries/{entry_id}/reveal")
def reveal(entry_id: UUID,request: Request):
    with database().begin() as conn:
        key = unlocked(conn,request,True)
        payload = conn.scalar(text("""UPDATE devvault.vault_entry SET accessed_at=now()
            WHERE id=:i RETURNING payload"""),{"i":entry_id})
        if payload is None:
            raise HTTPException(404,"Entry unavailable")
        result = json.loads(unseal(key,payload,context(entry_id)))
        audit(conn,"vault_entry_revealed")
        return result


@router.put("/entries/{entry_id}")
def update(entry_id: UUID,body: Entry,request: Request):
    with database().begin() as conn:
        key = unlocked(conn,request,True)
        changed = conn.execute(text("""UPDATE devvault.vault_entry SET title=:t,category=:c,payload=:p,
            modified_at=now() WHERE id=:i"""),dict(i=entry_id,t=body.title,c=body.category,p=encode(key,entry_id,body)))
        if not changed.rowcount:
            raise HTTPException(404,"Entry unavailable")
        audit(conn,"vault_entry_updated")
    return {"id":entry_id}


@router.delete("/entries/{entry_id}")
def delete(entry_id: UUID,request: Request):
    with database().begin() as conn:
        unlocked(conn,request,True)
        if not conn.execute(text("DELETE FROM devvault.vault_entry WHERE id=:i"),{"i":entry_id}).rowcount:
            raise HTTPException(404,"Entry unavailable")
        audit(conn,"vault_entry_deleted")
    return {"deleted":True}


class FieldChange(BaseModel):
    name:str=Field(min_length=1,max_length=100)
    value:SecretStr=Field(min_length=1,max_length=1048576)
    credential_rotated:bool=False


@router.patch("/entries/{entry_id}/field")
def change_field(entry_id:UUID,body:FieldChange,request:Request):
    with database().begin() as conn:
        key=unlocked(conn,request,True)
        payload=conn.scalar(text("SELECT payload FROM devvault.vault_entry WHERE id=:id FOR UPDATE"),{"id":entry_id})
        if payload is None:
            raise HTTPException(404,"Entry unavailable")
        fields=json.loads(unseal(key,payload,context(entry_id)))
        fields[body.name]=body.value.get_secret_value()
        data=json.dumps(fields).encode()
        if len(fields)>64 or len(data)>1048576:
            raise HTTPException(413,"Secret fields exceed size limit")
        conn.execute(text("""UPDATE devvault.vault_entry SET payload=:p,modified_at=now(),
            rotated_on=CASE WHEN :rotated THEN CURRENT_DATE ELSE rotated_on END WHERE id=:id"""),
            {"id":entry_id,"p":seal(key,data,context(entry_id)),"rotated":body.credential_rotated})
        audit(conn,"vault_entry_updated")
        return {"id":entry_id}


def replace_envelope(conn, passphrase, key):
    salt,wrapped = wrap(passphrase,key)
    conn.execute(text("UPDATE devvault.vault_envelope SET salt=:s,wrapped=:w"),{"s":salt,"w":wrapped})


def confirm_master(conn, body, key):
    envelope = conn.execute(text("SELECT salt,wrapped FROM devvault.vault_envelope FOR UPDATE")).one()
    try:
        verified = unwrap(body.passphrase.get_secret_value(),envelope.salt,envelope.wrapped)
    except InvalidTag:
        raise HTTPException(403,"Master passphrase rejected") from None
    if verified != key:
        raise HTTPException(423,"Unlock the vault again")


@router.post("/recovery-key")
def issue_recovery(body:Passphrase,request:Request):
    with database().begin() as conn:
        key=unlocked(conn,request,True)
        confirm_master(conn,body,key)
        recovery=os.urandom(32)
        blob=seal(recovery,key,b"devvault/offline-recovery/v1")
        conn.execute(text("UPDATE devvault.vault_envelope SET recovery_wrap=:blob"),{"blob":blob})
        audit(conn,"vault_recovery_key_issued")
        return {"recovery_key":recovery.hex()}


@router.post("/recover")
def recover(body:Recovery,request:Request):
    with database().begin() as conn:
        limit(conn,"vault_recovery_failed")
        authorize(conn,request,True)
        blob=conn.scalar(text("SELECT recovery_wrap FROM devvault.vault_envelope FOR UPDATE"))
        try:
            if not blob:
                raise ValueError()
            key=unseal(bytes.fromhex(body.recovery_key.get_secret_value()),blob,b"devvault/offline-recovery/v1")
        except (ValueError,InvalidTag):
            audit(conn,"vault_recovery_failed")
        else:
            replace_envelope(conn,body.replacement.get_secret_value(),key)
            conn.execute(text("UPDATE devvault.vault_envelope SET recovery_wrap=NULL"))
            leases.clear()
            audit(conn,"vault_recovered")
            return {"locked":True}
    raise HTTPException(403,"Recovery key rejected")


@router.post("/passphrase")
def change_passphrase(body: Replacement, request: Request):
    with database().begin() as conn:
        key = unlocked(conn,request,True)
        confirm_master(conn,body,key)
        replace_envelope(conn,body.replacement.get_secret_value(),key)
        leases.clear()
        audit(conn,"vault_passphrase_changed")
    return {"locked":True}


@router.post("/rotate")
def rotate(body: Passphrase,request: Request):
    with database().begin() as conn:
        key = unlocked(conn,request,True)
        confirm_master(conn,body,key)
        replacement = os.urandom(32)
        for row in conn.execute(text("SELECT id,payload FROM devvault.vault_entry FOR UPDATE")):
            data = unseal(key,row.payload,context(row.id))
            conn.execute(text("UPDATE devvault.vault_entry SET payload=:p WHERE id=:i"),
                         {"p":seal(replacement,data,context(row.id)),"i":row.id})
        replace_envelope(conn,body.passphrase.get_secret_value(),replacement)
        import hashlib
        for row in conn.execute(text("SELECT id,content FROM devvault.attachment WHERE encrypted FOR UPDATE")):
            aad=b"devvault/attachment/v1/"+row.id.bytes
            updated=seal(replacement,unseal(key,row.content,aad),aad)
            conn.execute(text("UPDATE devvault.attachment SET content=:c,sha256=:h WHERE id=:id"),
                         {"c":updated,"h":hashlib.sha256(updated).digest(),"id":row.id})
        conn.execute(text("UPDATE devvault.vault_envelope SET recovery_wrap=NULL"))
        leases.clear()
        audit(conn,"vault_key_rotated")
    return {"locked":True}
