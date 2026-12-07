"""Project metadata is ordinary PostgreSQL data. Credentials are linked by UUID."""
from datetime import date
import json
from math import isfinite
import re
from typing import Literal
from urllib.parse import urlsplit
from uuid import UUID
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, JsonValue, field_validator
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from .auth import audit, session
from .db import database
from .custom_fields import CustomField

router = APIRouter(prefix="/api/v1/projects")

_URL_FIELDS = {"Development URL", "Testing URL", "Staging URL", "Production URL", "Documentation URL"}
_DATE_FIELDS = {"Start date", "Completion date", "Deployment date", "Maintenance date", "Deadline"}
_COUNT_FIELDS = {"Total records", "Completed records", "Pending records", "Rejected records", "Duplicate records"}
_METRIC_FIELDS = {"Precision", "Recall", "F1", "mAP", "Accuracy", "Progress"}


def validate_project_details(details: dict[str, JsonValue]) -> None:
    for key, value in details.items():
        if value is None or value == "" or key == "custom_fields":
            continue
        if key in _URL_FIELDS:
            if not isinstance(value, str):
                raise ValueError(f"{key} must be an HTTP or HTTPS URL")
            try:
                url = urlsplit(value)
                valid = url.scheme in ("https", "http") and bool(url.hostname) and not url.username and not url.password
            except ValueError:
                valid = False
            if not valid:
                raise ValueError(f"{key} must be an HTTP or HTTPS URL without embedded credentials")
        elif key in _DATE_FIELDS:
            if not isinstance(value, str):
                raise ValueError(f"Use an ISO calendar date for {key}")
            try:
                date.fromisoformat(value)
            except ValueError:
                raise ValueError(f"Use an ISO calendar date for {key}") from None
        elif key == "Currency":
            if not isinstance(value, str) or not re.fullmatch(r"[A-Z]{3}", value):
                raise ValueError("Use a three-letter currency code")
        elif key == "Cost":
            text_val = str(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else value
            if not isinstance(text_val, str) or not re.fullmatch(r"[0-9]{1,15}(?:\.[0-9]{1,6})?", text_val):
                raise ValueError("Use a non-negative decimal cost")
        elif key in _COUNT_FIELDS:
            if isinstance(value, bool):
                raise ValueError(f"{key} must be a non-negative integer")
            text_val = str(value) if isinstance(value, int) else value
            if not isinstance(text_val, str) or not (text_val.isascii() and text_val.isdigit()):
                raise ValueError(f"{key} must be a non-negative integer")
        elif key in _METRIC_FIELDS:
            if isinstance(value, bool):
                raise ValueError(f"{key} must be a non-negative number")
            try:
                raw = value.rstrip("%").strip() if isinstance(value, str) else value
                num = float(raw)
            except (TypeError, ValueError):
                raise ValueError(f"{key} must be a non-negative number") from None
            if not isfinite(num) or num < 0:
                raise ValueError(f"{key} must be a non-negative number")


class Project(BaseModel):
    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)
    code: str = Field(min_length=1,max_length=64)
    name: str = Field(min_length=1,max_length=200)
    category: str = Field(default="Other",min_length=1,max_length=100)
    status: str = Field(default="Planned",min_length=1,max_length=80)
    archived: bool = False
    favorite: bool = False
    tags:set[str]|None=Field(default=None,max_length=64)
    related:set[UUID]|None=Field(default=None,max_length=100)
    details: dict[str,JsonValue] = Field(default_factory=dict,max_length=200)

    @field_validator("details")
    @classmethod
    def bounded_details(cls,value):
        if len(json.dumps(value).encode()) > 65536:
            raise ValueError("Project metadata exceeds size limit")
        validate_project_details(value)
        return value


project_view="""SELECT p.*,ARRAY(SELECT t.name FROM devvault.tag t JOIN devvault.project_tag pt ON pt.tag_id=t.id
    WHERE pt.project_id=p.id ORDER BY t.name) AS tags,ARRAY(SELECT related_id FROM devvault.project_relation
    WHERE project_id=p.id ORDER BY related_id) AS related FROM devvault.project p"""


def record(conn,project_id,body):
    if "custom_fields" in body.details and isinstance(body.details["custom_fields"],list):
        from pydantic import ValidationError
        try:
            fields=[CustomField.model_validate(f) for f in body.details["custom_fields"]]
        except ValidationError:
            raise HTTPException(422,"Invalid custom field definition or value") from None
        if len(fields)>100 or len({f.label.casefold() for f in fields})!=len(fields):
            raise HTTPException(422,"Custom field names must be unique")
        for field in fields:
            if field.kind in ("file","entity") and field.value:
                table="attachment" if field.kind=="file" else "asset"
                if not conn.scalar(text(f"SELECT EXISTS(SELECT FROM devvault.{table} WHERE id=:id)"),{"id":UUID(field.value)}):
                    raise HTTPException(409,"Custom field reference unavailable")
    if body.tags is not None:
        if any(not t or len(t)>80 for t in body.tags):
            raise HTTPException(422,"Invalid tag name")
        conn.execute(text("DELETE FROM devvault.project_tag WHERE project_id=:id"),{"id":project_id})
        for tag in sorted(body.tags):
            conn.execute(text("""INSERT INTO devvault.tag(name) VALUES(:t) ON CONFLICT(name) DO NOTHING"""),{"t":tag})
            conn.execute(text("""INSERT INTO devvault.project_tag(project_id,tag_id)
                SELECT :id,id FROM devvault.tag WHERE name=:t"""),{"id":project_id,"t":tag})
    if body.related is not None:
        conn.execute(text("DELETE FROM devvault.project_relation WHERE project_id=:id"),{"id":project_id})
        if body.related:
            try:
                conn.execute(text("INSERT INTO devvault.project_relation VALUES(:id,:other)"),
                             [{"id":project_id,"other":other} for other in body.related])
            except IntegrityError:
                raise HTTPException(409,"Invalid related project") from None
    conn.execute(text(f"""INSERT INTO devvault.project_version(project_id,revision,snapshot)
        SELECT id,revision,to_jsonb(v) FROM ({project_view} WHERE p.id=:id) v"""),{"id":project_id})


@router.get("")
def browse(request: Request, category: str|None=None, status: str|None=None, archived: bool=False,
           favorite: bool|None=None, sort: Literal["name","modified_at","created_at"]="name",
           offset: int=Query(0,ge=0), limit: int=Query(50,ge=1,le=200)):
    with database().begin() as conn:
        session(conn,request)
        params = dict(archived=archived,offset=offset,limit=limit)
        clauses = ["archived=:archived"]
        for column,value in (("category",category),("status",status),("favorite",favorite)):
            if value is not None:
                clauses.append(column+"=:"+column)
                params[column] = value
        conditions = " AND ".join(clauses)
        return list(conn.execute(text(f"""{project_view} WHERE {conditions}
               ORDER BY {sort},id OFFSET :offset LIMIT :limit"""),params).mappings())


@router.get("/{project_id}")
def get_project(project_id: UUID,request: Request):
    with database().begin() as conn:
        session(conn,request)
        row = conn.execute(text(project_view+" WHERE p.id=:id"),{"id":project_id}).mappings().first()
        if row is None:
            raise HTTPException(404,"Project unavailable")
        return dict(row)


@router.post("")
def create(body: Project,request: Request):
    with database().begin() as conn:
        session(conn,request)
        values = body.model_dump()
        values["details"] = json.dumps(body.details)
        try:
            result = conn.execute(text("""INSERT INTO devvault.project(code,name,category,status,archived,favorite,details)
                VALUES (:code,:name,:category,:status,:archived,:favorite,CAST(:details AS jsonb)) RETURNING *"""),values)
        except IntegrityError as exc:
            if exc.orig.sqlstate == "23505":
                raise HTTPException(409,"Project code already exists") from None
            raise
        row = result.mappings().one()
        record(conn,row.id,body)
        audit(conn,"project_created")
        return dict(row)


@router.put("/{project_id}")
def edit(project_id: UUID,body: Project,request: Request,revision: int=Query(ge=1)):
    with database().begin() as conn:
        session(conn,request)
        values = body.model_dump()
        values.update(details=json.dumps(body.details),id=project_id,revision=revision)
        try:
            row = conn.execute(text("""UPDATE devvault.project SET code=:code,name=:name,category=:category,
                status=:status,favorite=:favorite,archived=:archived,details=CAST(:details AS jsonb),
                modified_at=now(),revision=revision+1 WHERE id=:id AND revision=:revision RETURNING *"""),values).mappings().first()
        except IntegrityError as exc:
            if exc.orig.sqlstate == "23505":
                raise HTTPException(409,"Project code already exists") from None
            raise
        if row is None:
            raise HTTPException(409,"Reload the project before saving")
        record(conn,project_id,body)
        audit(conn,"project_updated")
        return dict(row)


@router.get("/{project_id}/versions")
def history(project_id: UUID,request: Request,offset: int=Query(0,ge=0)):
    with database().begin() as conn:
        session(conn,request)
        return list(conn.execute(text("""SELECT revision,snapshot,recorded_at FROM devvault.project_version
            WHERE project_id=:id ORDER BY revision DESC OFFSET :offset LIMIT 50"""),{"id":project_id,"offset":offset}).mappings())


@router.get("/{project_id}/sections/{section}")
def linked_records(project_id:UUID,section:Literal["technology","repository","platform","email","database","domain",
        "credentials","deployment","maintenance","task","document","files","dependencies","activity"],request:Request,
        offset:int=Query(0,ge=0)):
    with database().begin() as conn:
        session(conn,request)
        if not conn.scalar(text("SELECT EXISTS(SELECT FROM devvault.project WHERE id=:id)"),{"id":project_id}):
            raise HTTPException(404,"Project unavailable")
        if section in ("technology","repository","platform","email","database","domain"):
            sql="""SELECT a.id,a.name,a.modified_at AS updated FROM devvault.asset a JOIN devvault.project_asset l
                ON a.id=l.asset_id WHERE l.project_id=:id AND a.kind=:kind"""
        elif section in ("deployment","maintenance","task","document"):
            sql="SELECT id,title AS name,modified_at AS updated FROM devvault.work_item WHERE project_id=:id AND kind=:kind"
        elif section=="files":
            sql="SELECT id,filename AS name,created_at AS updated FROM devvault.attachment WHERE project_id=:id"
        elif section=="credentials":
            sql="""SELECT v.id,v.title AS name,v.modified_at AS updated FROM devvault.vault_entry v
                JOIN devvault.project_credential l ON l.entry_id=v.id WHERE l.project_id=:id"""
        elif section=="dependencies":
            sql="""SELECT d.repo_id AS id,concat(x->>'name',' ',x->>'version',' · ',d.source) AS name,d.captured_at AS updated
                FROM devvault.dependency_inventory d JOIN devvault.project_asset l ON l.asset_id=d.repo_id
                CROSS JOIN LATERAL jsonb_array_elements(d.inventory) x WHERE l.project_id=:id"""
        else:
            sql="""SELECT project_id AS id,concat('Project revision ',revision) AS name,recorded_at AS updated
                FROM devvault.project_version WHERE project_id=:id UNION ALL
                SELECT id,title,modified_at FROM devvault.work_item WHERE project_id=:id"""
        return list(conn.execute(text(f"SELECT * FROM ({sql}) q ORDER BY updated DESC,name,id OFFSET :o LIMIT 50"),
                                 {"id":project_id,"kind":section,"o":offset}).mappings())


@router.delete("/{project_id}")
def remove(project_id: UUID,request: Request,revision: int=Query(ge=1)):
    with database().begin() as conn:
        session(conn,request)
        if not conn.execute(text("DELETE FROM devvault.project WHERE id=:id AND revision=:r"),
                            {"id":project_id,"r":revision}).rowcount:
            raise HTTPException(409,"Reload the project before deleting")
        audit(conn,"project_deleted")
        return {"deleted":True}
