import json
from datetime import date
import ipaddress
import re
from urllib.parse import urlsplit
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from .auth import audit, session
from .db import database

router = APIRouter(prefix="/api/v1/assets")
Kind = Literal["technology","platform","email","database","domain","repository"]
fields = {
    "technology":"category declared_version resolved_version installed_version documentation release_date eol_date support_status detection_source",
    "platform":"provider account username plan url subscription_start subscription_end renewal_date cost currency mfa_status status notes",
    "email":"address provider purpose classification creation_date mfa_status",
    "database":"engine version host port database schema username environment provider ssl size backup_date next_backup connection_status",
    "domain":"domain registrar dns nameservers registration_date expiry renewal ssl_expiry hosting_plan server_ip cost currency auto_renew",
    "repository":"provider remote_id owner url description visibility languages default_branch size license created updated pushed local_path",
}


class Asset(BaseModel):
    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)
    name: str = Field(min_length=1,max_length=240)
    details: dict[str,str] = Field(default_factory=dict,max_length=50)
    projects: set[UUID] = Field(default_factory=set,max_length=200)
    credentials: set[UUID] = Field(default_factory=set,max_length=200)
    related: set[UUID] = Field(default_factory=set,max_length=200)


@router.get("/schema")
def schema(request: Request):
    with database().begin() as conn:
        session(conn,request)
        return {kind:names.split() for kind,names in fields.items()}


@router.get("/{kind}")
def browse(kind: Kind,request: Request,offset:int=Query(0,ge=0),limit:int=Query(50,ge=1,le=200)):
    with database().begin() as conn:
        session(conn,request)
        return list(conn.execute(text("""SELECT a.*,
            ARRAY(SELECT project_id FROM devvault.project_asset WHERE asset_id=a.id) AS projects,
            ARRAY(SELECT entry_id FROM devvault.asset_credential WHERE asset_id=a.id) AS credentials,
            ARRAY(SELECT target_id FROM devvault.asset_relation WHERE source_id=a.id) AS related
            FROM devvault.asset a WHERE kind=:kind ORDER BY name,id OFFSET :offset LIMIT :limit"""),
            dict(kind=kind,offset=offset,limit=limit)).mappings())


def persist(conn,kind,body,asset_id=None,revision=None):
    if set(body.details)-set(fields[kind].split()) or len(json.dumps(body.details).encode())>65536:
        raise HTTPException(422,"Unsupported or oversized asset fields")
    try:
        validate_details(body.details)
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from None
    params=dict(kind=kind,name=body.name,details=json.dumps(body.details),id=asset_id,rev=revision)
    if asset_id is None:
        sql="""INSERT INTO devvault.asset(kind,name,details) VALUES(:kind,:name,CAST(:details AS jsonb)) RETURNING id,revision"""
    else:
        sql="""UPDATE devvault.asset SET name=:name,details=CAST(:details AS jsonb),revision=revision+1,modified_at=now()
               WHERE id=:id AND kind=:kind AND revision=:rev RETURNING id,revision"""
    try:
        row = conn.execute(text(sql),params).mappings().first()
        if not row:
            raise HTTPException(409,"Reload the asset before saving")
        for table,source,target,ids in (
            ("project_asset","asset_id","project_id",body.projects),
            ("asset_credential","asset_id","entry_id",body.credentials),
            ("asset_relation","source_id","target_id",body.related)):
            conn.execute(text(f"DELETE FROM devvault.{table} WHERE {source}=:id"),{"id":row.id})
            if ids:
                conn.execute(text(f"INSERT INTO devvault.{table}({source},{target}) VALUES(:id,:target)"),
                             [{"id":row.id,"target":linked} for linked in ids])
    except IntegrityError:
        raise HTTPException(409,"Duplicate name or invalid relationship") from None
    audit(conn,"asset_updated" if asset_id else "asset_created")
    return dict(row)


def validate_details(details):
    dates={"release_date","eol_date","subscription_start","subscription_end","renewal_date","creation_date",
           "backup_date","next_backup","registration_date","expiry","renewal","ssl_expiry"}
    for key,value in details.items():
        if not value:
            continue
        if key in dates:
            try:
                date.fromisoformat(value)
            except ValueError:
                raise ValueError("Use an ISO calendar date for "+key) from None
        if key=="port" and not (value.isascii() and value.isdigit() and len(value)<=5 and 1<=int(value)<=65535):
            raise ValueError("Port must be between 1 and 65535")
        if key=="currency" and not re.fullmatch("[A-Z]{3}",value):
            raise ValueError("Use a three-letter currency code")
        if key=="cost" and not re.fullmatch(r"[0-9]{1,15}(?:\.[0-9]{1,6})?",value):
            raise ValueError("Use a non-negative decimal cost")
        if key in ("url","documentation"):
            try:
                url=urlsplit(value)
                valid=url.scheme in ("https","http") and bool(url.hostname) and not url.username and not url.password
            except ValueError:
                valid=False
            if not valid:
                raise ValueError("Use an HTTP or HTTPS URL without embedded credentials")
        if key=="address" and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+",value):
            raise ValueError("Invalid email address")
        if key=="server_ip":
            try:
                ipaddress.ip_address(value)
            except ValueError:
                raise ValueError("Invalid IP address") from None


@router.post("/{kind}")
def create(kind: Kind,body: Asset,request: Request):
    with database().begin() as conn:
        session(conn,request)
        return persist(conn,kind,body)


@router.put("/{kind}/{asset_id}")
def update(kind: Kind,asset_id:UUID,body:Asset,request:Request,revision:int=Query(ge=1)):
    with database().begin() as conn:
        session(conn,request)
        return persist(conn,kind,body,asset_id,revision)


@router.delete("/{kind}/{asset_id}")
def delete(kind:Kind,asset_id:UUID,request:Request,revision:int=Query(ge=1)):
    with database().begin() as conn:
        session(conn,request)
        if not conn.execute(text("DELETE FROM devvault.asset WHERE kind=:k AND id=:i AND revision=:r"),
                            dict(k=kind,i=asset_id,r=revision)).rowcount:
            raise HTTPException(409,"Reload the asset before deleting")
        audit(conn,"asset_deleted")
        return {"deleted":True}
