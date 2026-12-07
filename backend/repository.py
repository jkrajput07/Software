"""Inventory from owner-selected manifest text. Never run imported code."""
import json
import re
import tomllib
import httpx
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text
from .auth import audit, session
from .db import database
from .vault import unlocked, context
from .vault_crypto import unseal
from .assets import Asset,persist

router = APIRouter(prefix="/api/v1/repositories")
name_pattern = re.compile(r"@?[a-z0-9_.-]+(?:[/:][a-z0-9_.-]+)*",re.I)
version_pattern = re.compile(r"[0-9~^<>=!*,. |+a-zA-Z_-]{1,100}")


class Manifest(BaseModel):
    filename: Literal["package.json","package-lock.json","Cargo.toml","Cargo.lock","pyproject.toml",
                      "composer.json","composer.lock","go.mod","Gemfile.lock","pubspec.lock","Dockerfile",
                      "pom.xml","project.csproj","requirements.txt"]
    content: str = Field(max_length=512000)


def inventory(manifest):
    items = []
    def add(name,version,kind):
        if not isinstance(name,str) or len(name)>180 or not name_pattern.fullmatch(name):
            return
        if not isinstance(version,str) or not version_pattern.fullmatch(version):
            version = None
        items.append(dict(name=name,version=version,kind=kind,source=manifest.filename))
        if len(items)>5000:
            raise ValueError("Too many dependencies")
    if manifest.filename.endswith(".json") or manifest.filename=="composer.lock":
        data = json.loads(manifest.content)
    elif manifest.filename.endswith(".toml") or manifest.filename=="Cargo.lock":
        data = tomllib.loads(manifest.content)
    if manifest.filename in ("composer.json","composer.lock","Cargo.lock"):
        if manifest.filename=="composer.json":
            for group in ("require","require-dev"):
                for name,version in data.get(group,{}).items():
                    add(name,version,"declared")
        else:
            groups=("packages","packages-dev") if manifest.filename=="composer.lock" else ("package",)
            for group in groups:
                for pkg in data.get(group,[]):
                    add(pkg.get("name"),pkg.get("version"),"resolved")
    elif manifest.filename in ("pom.xml","project.csproj"):
        from xml.etree.ElementTree import fromstring,ParseError
        if re.search(r"<!\s*(?:DOCTYPE|ENTITY)\b",manifest.content,re.I):
            raise ValueError("Unsupported XML declaration")
        try:
            root=fromstring(manifest.content)
        except ParseError:
            raise ValueError("Invalid XML") from None
        if manifest.filename=="pom.xml":
            for node in root.findall(".//{*}dependencies/{*}dependency"):
                group=node.findtext("{*}groupId","")
                artifact=node.findtext("{*}artifactId","")
                add(group+":"+artifact,node.findtext("{*}version"),"declared")
        else:
            for node in root.findall(".//{*}PackageReference"):
                add(node.get("Include"),node.get("Version") or node.findtext("{*}Version"),"declared")
    elif manifest.filename=="go.mod":
        block=False
        for line in manifest.content.splitlines():
            line=line.partition("//")[0].strip()
            if line=="require (":
                block=True
            elif line==")":
                block=False
            elif block or line.startswith("require "):
                parts=line.removeprefix("require ").split()
                if len(parts)==2:
                    add(*parts,"declared")
    elif manifest.filename=="Gemfile.lock":
        for name,version in re.findall(r"^    ([\w.-]+) \(([\w.-]+)\)$",manifest.content,re.M):
            add(name,version,"resolved")
    elif manifest.filename=="pubspec.lock":
        package=None
        for line in manifest.content.splitlines():
            match=re.fullmatch(r"  ([\w.-]+):",line)
            if match:
                package=match.group(1)
            elif package and line.startswith("    version: "):
                add(package,line.split(": ",1)[1].strip("\"'"),"resolved")
                package=None
    elif manifest.filename=="Dockerfile":
        for image in re.findall(r"^\s*FROM\s+(?:--platform=\S+\s+)?([\w./:-]+)(?:\s|$)",manifest.content,re.I|re.M):
            last=image.rsplit("/",1)[-1]
            name,version=image.rsplit(":",1) if ":" in last else (image,None)
            add(name,version,"declared")
    elif manifest.filename=="requirements.txt":
        from packaging.requirements import Requirement,InvalidRequirement
        for line in manifest.content.splitlines():
            try:
                requirement=Requirement(line.partition("#")[0].strip())
            except InvalidRequirement:
                continue
            add(requirement.name,str(requirement.specifier) or None,"declared")
    elif manifest.filename == "package-lock.json":
        for path,entry in data.get("packages",{}).items():
            if "node_modules/" in path:
                add(path.rsplit("node_modules/",1)[1],entry.get("version"),"resolved")
    elif manifest.filename == "pyproject.toml":
        from packaging.requirements import Requirement
        for spec in data.get("project",{}).get("dependencies",[]):
            requirement = Requirement(spec)
            add(requirement.name,str(requirement.specifier) or None,"declared")
    else:
        groups = ("dependencies","devDependencies","peerDependencies","optionalDependencies") if manifest.filename=="package.json" else ("dependencies","dev-dependencies","build-dependencies")
        for group in groups:
            for name,value in data.get(group,{}).items():
                add(name,value.get("version") if isinstance(value,dict) else value,"declared")
    return sorted(items,key=lambda item:(item["name"],item["kind"]))


@router.post("/{repo_id}/preview")
def preview(repo_id:UUID,body:Manifest,request:Request):
    with database().begin() as conn:
        session(conn,request)
        if not conn.scalar(text("SELECT EXISTS(SELECT FROM devvault.asset WHERE id=:id AND kind='repository')"),{"id":repo_id}):
            raise HTTPException(404,"Repository unavailable")
        try:
            result = inventory(body)
        except (ValueError,TypeError,AttributeError,RecursionError):
            raise HTTPException(422,"Invalid or unsupported manifest structure") from None
        audit(conn,"repository_manifest_previewed")
        return {"detected_at":datetime.now(timezone.utc),"dependencies":result}


class GithubSource(BaseModel):
    owner:str=Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9-]{0,38}$")
    repository:str=Field(pattern=r"^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,99}$")
    credential_id:UUID|None=None


class ReviewedManifest(Manifest):
    relative_path:str=Field(min_length=1,max_length=512)
    expected_revision:int=Field(ge=1)


@router.post("/{repo_id}/dependencies")
def save_inventory(repo_id:UUID,body:ReviewedManifest,request:Request):
    from pathlib import PurePosixPath
    path=PurePosixPath(body.relative_path)
    if (path.is_absolute() or ".." in path.parts or "\\" in body.relative_path or ":" in body.relative_path
        or not (path.name==body.filename or body.filename=="project.csproj" and path.suffix==".csproj")):
        raise HTTPException(422,"Invalid relative manifest path")
    with database().begin() as conn:
        session(conn,request)
        row=conn.execute(text("""UPDATE devvault.asset SET revision=revision+1,modified_at=now()
            WHERE kind='repository' AND id=:id AND revision=:r RETURNING revision"""),{"id":repo_id,"r":body.expected_revision}).first()
        if not row:
            raise HTTPException(409,"Repository changed. Review the manifest again")
        try:
            items=inventory(body)
        except (ValueError,TypeError,AttributeError,RecursionError):
            raise HTTPException(422,"Invalid manifest") from None
        conn.execute(text("""INSERT INTO devvault.dependency_inventory(repo_id,source,inventory)
            VALUES(:id,:s,CAST(:items AS jsonb)) ON CONFLICT(repo_id,source) DO UPDATE
            SET inventory=excluded.inventory,captured_at=now()"""),{"id":repo_id,"s":str(path),"items":json.dumps(items)})
        audit(conn,"repository_inventory_reviewed")
        return {"revision":row.revision,"dependencies":len(items)}


def github_read(source,token=None,suffix="",params=None):
    return github_get(f"/repos/{source.owner}/{source.repository}"+suffix,token,params)


def github_get(path,token=None,params=None):
    headers={"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2026-03-10"}
    if token:
        headers["Authorization"]="Bearer "+token
    try:
        with httpx.Client(base_url="https://api.github.com",headers=headers,follow_redirects=False,
                          trust_env=False,timeout=10) as client:
            with client.stream("GET",path,params=params) as response:
                if response.status_code in (403,429):
                    raise HTTPException(429 if response.status_code==429 or response.headers.get("x-ratelimit-remaining")=="0" else 403,
                                        "GitHub request limited or access denied")
                if response.status_code!=200:
                    raise HTTPException(502,"Repository metadata unavailable")
                data=bytearray()
                for chunk in response.iter_bytes(16384):
                    data.extend(chunk)
                    if len(data)>512000:
                        raise HTTPException(502,"GitHub response too large")
        return json.loads(data)
    except (ValueError,httpx.HTTPError):
        raise HTTPException(502,"GitHub read failed") from None


def github_metadata(source,token=None):
    try:
        info=github_read(source,token)
        name=info["full_name"]
        if name.casefold()!=f"{source.owner}/{source.repository}".casefold():
            raise ValueError("Repository mismatch")
        result={"provider":"GitHub","remote_id":str(int(info["id"])),"owner":name.split("/")[0],
                "url":"https://github.com/"+name}
        for target,origin in (("description","description"),("visibility","visibility"),("default_branch","default_branch"),
                              ("size","size"),("created","created_at"),("updated","updated_at"),("pushed","pushed_at")):
            if isinstance(info.get(origin),(int,str)):
                result[target]=str(info[origin])[:2048]
        if isinstance(info.get("license"),dict) and info["license"].get("spdx_id"):
            result["license"]=str(info["license"]["spdx_id"])[:80]
        return result
    except (ValueError,KeyError,TypeError,AttributeError,httpx.HTTPError):
        raise HTTPException(502,"GitHub metadata unavailable") from None


def linked_token(conn,repo_id,body,request):
    if not body.credential_id:
        return None
    key=unlocked(conn,request,True)
    blob=conn.scalar(text("""SELECT v.payload FROM devvault.vault_entry v JOIN devvault.asset_credential a
         ON a.entry_id=v.id WHERE a.asset_id=:r AND v.id=:i AND NOT v.archived"""),{"r":repo_id,"i":body.credential_id})
    if not blob:
        raise HTTPException(403,"Linked GitHub credential required")
    fields=json.loads(unseal(key,blob,context(body.credential_id)))
    token=fields.get("token") or fields.get("secret")
    if not isinstance(token,str) or not re.fullmatch(r"github_pat_[A-Za-z0-9_]{20,240}",token):
        raise HTTPException(422,"Fine-grained GitHub token required")
    return token


class AccountSource(BaseModel):
    owner:str=Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9-]{0,38}$")
    platform_id:UUID|None=None
    credential_id:UUID|None=None
    page:int=Field(default=1,ge=1,le=10000)


class ImportRepository(GithubSource):
    platform_id:UUID|None=None
    projects:set[UUID]=Field(default_factory=set,max_length=200)


def account_token(conn,source,request):
    if source.platform_id:
        provider=conn.scalar(text("SELECT lower(details->>'provider') FROM devvault.asset WHERE kind='platform' AND id=:id"),
                             {"id":source.platform_id})
        if provider!="github":
            raise HTTPException(422,"Select a GitHub platform account")
    if source.credential_id and not source.platform_id:
        raise HTTPException(422,"Choose the account linked to this credential")
    return linked_token(conn,source.platform_id,source,request)


@router.post("/github/discover")
def discover(source:AccountSource,request:Request):
    with database().begin() as conn:
        session(conn,request)
        token=account_token(conn,source,request)
        path="/user/repos" if token else f"/users/{source.owner}/repos"
        rows=github_get(path,token,{"per_page":30,"page":source.page,"sort":"updated"})
        audit(conn,"github_repositories_listed")
        return {"rows":[{"owner":r["owner"]["login"],"repository":r["name"],"visibility":r.get("visibility")} for r in rows],
                "more":len(rows)==30}


@router.post("/github/import")
def import_repository(source:ImportRepository,request:Request):
    with database().begin() as conn:
        session(conn,request)
        token=account_token(conn,source,request)
        meta=github_metadata(source,token)
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:id,0))"),{"id":"github:"+meta["remote_id"]})
        if conn.scalar(text("SELECT EXISTS(SELECT FROM devvault.asset WHERE kind='repository' AND details->>'remote_id'=:id)"),
                       {"id":meta["remote_id"]}):
            raise HTTPException(409,"Repository already registered")
        row=persist(conn,"repository",Asset(name=source.owner+"/"+source.repository,details=meta,projects=source.projects,
                    related={source.platform_id} if source.platform_id else set(),
                    credentials={source.credential_id} if source.credential_id else set()))
        conn.execute(text("INSERT INTO devvault.repository_snapshot(repo_id,base_revision,metadata,applied_at) VALUES(:id,:r,CAST(:m AS jsonb),now())"),
                     {"id":row["id"],"r":row["revision"],"m":json.dumps(meta)})
        audit(conn,"github_repository_imported")
        return row


class Activity(GithubSource):
    section:Literal["branches","commits","releases","tags","issues","pulls","languages","tree","readme"]
    page:int=Field(default=1,ge=1,le=10000)


@router.post("/{repo_id}/activity")
def activity(repo_id:UUID,body:Activity,request:Request):
    with database().begin() as conn:
        session(conn,request)
        if not conn.scalar(text("SELECT EXISTS(SELECT FROM devvault.asset WHERE id=:id AND kind='repository')"),{"id":repo_id}):
            raise HTTPException(404,"Repository unavailable")
        token=linked_token(conn,repo_id,body,request)
        if body.section=="readme":
            import base64
            data=github_read(body,token,"/readme")
            if data.get("encoding")!="base64" or data.get("size",0)>250000:
                raise HTTPException(422,"README is larger than the display limit or unsupported")
            try:
                content=base64.b64decode("".join(data["content"].split()),validate=True).decode("utf-8-sig")
            except (KeyError,ValueError):
                raise HTTPException(422,"README is not UTF-8 text") from None
            audit(conn,"repository_readme_read")
            # Render as text in React. No HTML interpretation, embeds or subresource loads.
            return {"text":content,"rows":[],"more":False}
        if body.section=="languages":
            data=github_read(body,token,"/languages")
            rows=[{"name":k,"bytes":v} for k,v in data.items() if isinstance(v,int)]
        elif body.section=="tree":
            data=github_read(body,token,"/git/trees/HEAD",{"recursive":1})
            rows=[{"path":x["path"],"type":x["type"]} for x in data.get("tree",[]) if x.get("mode")!="120000"
                  and not any(p.startswith(".") for p in x["path"].split("/"))]
            start=(body.page-1)*50
            audit(conn,"repository_tree_read")
            return {"rows":rows[start:start+50],"more":len(rows)>start+50,"partial":bool(data.get("truncated"))}
        else:
            data=github_read(body,token,"/"+body.section,{"page":body.page,"per_page":50})
            rows=[{k:v for k,v in row.items() if k in ("name","number","state","sha","tag_name","published_at","updated_at","title")
                   and isinstance(v,(str,int))} for row in data]
        audit(conn,"repository_activity_read")
        return {"rows":rows,"more":body.section!="languages" and len(rows)==50}


@router.post("/{repo_id}/snapshots")
def capture(repo_id:UUID,body:GithubSource,request:Request):
    with database().begin() as conn:
        session(conn,request)
        rev=conn.scalar(text("SELECT revision FROM devvault.asset WHERE id=:id AND kind='repository'"),{"id":repo_id})
        if rev is None:
            raise HTTPException(404,"Repository unavailable")
        token=linked_token(conn,repo_id,body,request)
        metadata=github_metadata(body,token)
        row=conn.execute(text("""INSERT INTO devvault.repository_snapshot(repo_id,base_revision,metadata)
            VALUES(:id,:r,CAST(:m AS jsonb)) RETURNING *"""),dict(id=repo_id,r=rev,m=json.dumps(metadata))).mappings().one()
        audit(conn,"repository_snapshot_captured")
        return dict(row)


@router.get("/{repo_id}/snapshots")
def snapshots(repo_id:UUID,request:Request):
    with database().begin() as conn:
        session(conn,request)
        return list(conn.execute(text("""SELECT * FROM devvault.repository_snapshot WHERE repo_id=:id
            ORDER BY captured_at DESC LIMIT 50"""),{"id":repo_id}).mappings())


@router.post("/{repo_id}/snapshots/{snapshot_id}/apply")
def apply(repo_id:UUID,snapshot_id:UUID,request:Request):
    with database().begin() as conn:
        session(conn,request)
        row=conn.execute(text("""UPDATE devvault.asset a SET details=a.details||s.metadata,
            revision=a.revision+1,modified_at=now() FROM devvault.repository_snapshot s
            WHERE a.id=:r AND s.repo_id=a.id AND s.id=:s AND s.applied_at IS NULL
            AND a.revision=s.base_revision RETURNING a.revision"""),{"r":repo_id,"s":snapshot_id}).first()
        if not row:
            raise HTTPException(409,"Repository changed or snapshot already applied")
        conn.execute(text("UPDATE devvault.repository_snapshot SET applied_at=now() WHERE id=:s"),{"s":snapshot_id})
        audit(conn,"repository_snapshot_applied")
        return {"revision":row.revision}
