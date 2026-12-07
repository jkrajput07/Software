import hashlib
from urllib.parse import quote
from uuid import UUID,uuid4
from fastapi import APIRouter, HTTPException, Query, Request, Response
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from .auth import audit,session
from .db import database
from .vault import unlocked
from .vault_crypto import seal,unseal

router=APIRouter(prefix="/api/v1/attachments")
MAX_BYTES=16*1024*1024


@router.post("")
async def upload(request:Request,filename:str=Query(min_length=1,max_length=200),project_id:UUID|None=None,encrypted:bool=False):
    if any(ord(c)<32 or c in '/\\:<>"|?*' for c in filename) or filename in (".",".."):
        raise HTTPException(422,"Invalid filename")
    with database().begin() as conn:
        session(conn,request)
    data=bytearray()
    async for chunk in request.stream():
        if len(data)+len(chunk)>MAX_BYTES:
            raise HTTPException(413,"Attachment exceeds 16 MiB")
        data.extend(chunk)
    with database().begin() as conn:
        session(conn,request)
        attachment=uuid4()
        content=bytes(data)
        if encrypted:
            content=seal(unlocked(conn,request),content,b"devvault/attachment/v1/"+attachment.bytes)
        try:
            conn.execute(text("""INSERT INTO devvault.attachment(id,project_id,filename,content,sha256,encrypted,byte_count)
                VALUES(:id,:p,:name,:content,:hash,:encrypted,:size)"""),dict(id=attachment,p=project_id,name=filename,
                content=content,hash=hashlib.sha256(content).digest(),encrypted=encrypted,size=len(data)))
        except IntegrityError:
            raise HTTPException(409,"Project unavailable") from None
        audit(conn,"attachment_uploaded")
        return {"id":attachment}


@router.get("")
def browse(request:Request,offset:int=Query(default=0,ge=0)):
    with database().begin() as conn:
        session(conn,request)
        return list(conn.execute(text("""SELECT id,project_id,filename,byte_count,encrypted,created_at
            FROM devvault.attachment ORDER BY created_at DESC,id LIMIT 50 OFFSET :o"""),{"o":offset}).mappings())


@router.post("/{attachment}/download")
def download(attachment:UUID,request:Request):
    with database().begin() as conn:
        session(conn,request)
        row=conn.execute(text("SELECT * FROM devvault.attachment WHERE id=:id"),{"id":attachment}).first()
        if not row:
            raise HTTPException(404,"Attachment unavailable")
        if hashlib.sha256(row.content).digest()!=row.sha256:
            raise HTTPException(409,"Attachment integrity check failed")
        data=row.content
        if row.encrypted:
            data=unseal(unlocked(conn,request,True),data,b"devvault/attachment/v1/"+attachment.bytes)
        audit(conn,"attachment_downloaded")
        return Response(data,media_type="application/octet-stream",headers={
            "Content-Disposition":"attachment; filename*=UTF-8''"+quote(row.filename,safe="")})
