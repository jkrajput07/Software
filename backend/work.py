from datetime import date
import json
from typing import Literal
from uuid import UUID
from fastapi import APIRouter, HTTPException, Request, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from .db import database
from .auth import audit,session

router=APIRouter(prefix="/api/v1/work")
Kind=Literal["task","document","maintenance","deployment"]


class Check(BaseModel):
    label:str=Field(min_length=1,max_length=240)
    done:bool=False


class Item(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
    project_id:UUID|None=None
    title:str=Field(min_length=1,max_length=240)
    body:str=Field(default="",max_length=262144)
    status:Literal["Open","In progress","Complete"]="Open"
    priority:Literal["Low","Normal","High"]="Normal"
    due_date:date|None=None
    effort_minutes:int|None=Field(default=None,ge=0,le=10000000)
    recurrence_days:int|None=Field(default=None,ge=1,le=36500)
    checklist:list[Check]=Field(default_factory=list,max_length=200)
    deployment:dict[Literal["version","environment","repository","branch","commit","platform","url","date","status","rollback_notes"],str]=Field(default_factory=dict)


@router.get("/{kind}")
def browse(kind:Kind,request:Request,project_id:UUID|None=None,offset:int=Query(0,ge=0),
           start:date|None=None,end:date|None=None):
    with database().begin() as conn:
        session(conn,request)
        return list(conn.execute(text("""SELECT * FROM devvault.work_item WHERE kind=:kind
            AND (CAST(:p AS uuid) IS NULL OR project_id=:p)
            AND (CAST(:start AS date) IS NULL OR due_date>=:start) AND (CAST(:end AS date) IS NULL OR due_date<=:end)
            ORDER BY due_date NULLS LAST,title,id LIMIT 50 OFFSET :offset"""),dict(kind=kind,p=project_id,offset=offset,start=start,end=end)).mappings())


def write(conn,kind,body,item_id=None,revision=None):
    params=body.model_dump()
    if body.recurrence_days and (kind not in ("task","maintenance") or not body.due_date):
        raise HTTPException(422,"Recurring work requires a task or maintenance due date")
    if (body.deployment and kind!="deployment") or len(json.dumps(body.deployment))>16384:
        raise HTTPException(422,"Invalid deployment fields")
    params.update(checklist=json.dumps(params["checklist"]),deployment=json.dumps(params["deployment"]))
    params.update(kind=kind,id=item_id,r=revision)
    if item_id:
        sql="""UPDATE devvault.work_item SET title=:title,body=:body,project_id=:project_id,status=:status,
            priority=:priority,due_date=:due_date,checklist=CAST(:checklist AS jsonb),deployment=CAST(:deployment AS jsonb),
            effort_minutes=:effort_minutes,recurrence_days=:recurrence_days,revision=revision+1,modified_at=now()
            WHERE id=:id AND kind=:kind AND revision=:r RETURNING *"""
    else:
        sql="""INSERT INTO devvault.work_item(kind,title,body,project_id,status,priority,due_date,checklist,deployment,effort_minutes,recurrence_days)
            VALUES(:kind,:title,:body,:project_id,:status,:priority,:due_date,CAST(:checklist AS jsonb),CAST(:deployment AS jsonb),
            :effort_minutes,:recurrence_days) RETURNING *"""
    try:
        row=conn.execute(text(sql),params).mappings().first()
    except IntegrityError:
        raise HTTPException(409,"Project unavailable") from None
    if not row:
        raise HTTPException(409,"Reload before saving")
    if kind=="document":
        conn.execute(text("""INSERT INTO devvault.document_version(item_id,revision,title,body)
            VALUES(:id,:revision,:title,:body)"""),dict(row))
    if row.status=="Complete" and row.recurrence_days:
        conn.execute(text("""INSERT INTO devvault.work_item(kind,title,body,project_id,status,priority,due_date,
            checklist,effort_minutes,recurrence_days,previous_item)
            SELECT kind,title,body,project_id,'Open',priority,due_date+recurrence_days,
            CAST(:checks AS jsonb),effort_minutes,recurrence_days,id FROM devvault.work_item WHERE id=:id
            ON CONFLICT(previous_item) DO NOTHING"""),
            {"id":row.id,"checks":json.dumps([{"label":c.label,"done":False} for c in body.checklist])})
    audit(conn,kind+("_updated" if item_id else "_created"))
    return dict(row)


@router.post("/{kind}")
def create(kind:Kind,body:Item,request:Request):
    with database().begin() as conn:
        session(conn,request)
        return write(conn,kind,body)


@router.put("/{kind}/{item_id}")
def edit(kind:Kind,item_id:UUID,body:Item,request:Request,revision:int=Query(ge=1)):
    with database().begin() as conn:
        session(conn,request)
        return write(conn,kind,body,item_id,revision)


@router.delete("/{kind}/{item_id}")
def remove(kind:Kind,item_id:UUID,request:Request,revision:int=Query(ge=1)):
    with database().begin() as conn:
        session(conn,request)
        if not conn.execute(text("DELETE FROM devvault.work_item WHERE kind=:k AND id=:id AND revision=:r"),
                            dict(k=kind,id=item_id,r=revision)).rowcount:
            raise HTTPException(409,"Reload before deleting")
        audit(conn,kind+"_deleted")
        return {"deleted":True}


@router.get("/document/{item_id}/versions")
def versions(item_id:UUID,request:Request,offset:int=Query(0,ge=0)):
    with database().begin() as conn:
        session(conn,request)
        return list(conn.execute(text("""SELECT revision,title,body,recorded_at FROM devvault.document_version
            WHERE item_id=:id ORDER BY revision DESC LIMIT 20 OFFSET :o"""),dict(id=item_id,o=offset)).mappings())
