import csv
import io
from fastapi import APIRouter, HTTPException, Query, Request, Response
from sqlalchemy import text
from typing import Literal
from datetime import datetime
from xml.sax.saxutils import escape
from .auth import session
from .db import database

router=APIRouter(prefix="/api/v1")


@router.get("/dashboard")
def dashboard(request:Request):
    with database().begin() as conn:
        session(conn,request)
        return {"projects":conn.scalar(text("SELECT count(*) FROM devvault.project WHERE NOT archived")),
                "last_backup":conn.scalar(text("SELECT max(happened_at) FROM devvault.auth_event WHERE action='database_backup_verified'")),
                "repo_activity":list(conn.execute(text("""SELECT a.name,s.captured_at FROM devvault.repository_snapshot s
                    JOIN devvault.asset a ON a.id=s.repo_id ORDER BY s.captured_at DESC LIMIT 5""")).mappings()),
                "project_status":dict(conn.execute(text("SELECT status,count(*) FROM devvault.project WHERE NOT archived GROUP BY status")).all()),
                "assets":dict(conn.execute(text("SELECT kind,count(*) FROM devvault.asset GROUP BY kind")).all()),
                "categories":dict(conn.execute(text("SELECT category,count(*) FROM devvault.project WHERE NOT archived GROUP BY category")).all()),
                "technology_usage":dict(conn.execute(text("""SELECT a.name,count(p.project_id) FROM devvault.asset a
                    LEFT JOIN devvault.project_asset p ON p.asset_id=a.id WHERE a.kind='technology' GROUP BY a.id,a.name""")).all()),
                "creation_trend":dict(conn.execute(text("""SELECT to_char(created_at,'YYYY-MM'),count(*)
                    FROM devvault.project GROUP BY 1 ORDER BY 1""")).all()),
                "costs":dict(conn.execute(text("""SELECT details->>'currency',sum((details->>'cost')::numeric)
                    FROM devvault.asset WHERE kind IN ('platform','domain') AND details->>'currency' ~ '^[A-Z]{3}$'
                    AND details->>'cost' ~ '^[0-9]{1,15}([.][0-9]{1,6})?$' GROUP BY 1""")).all()),
                "tasks":dict(conn.execute(text("SELECT status,count(*) FROM devvault.work_item WHERE kind='task' GROUP BY status")).all()),
                "upcoming_tasks":list(conn.execute(text("""SELECT id,title,due_date FROM devvault.work_item WHERE kind='task'
                    AND status<>'Complete' AND due_date IS NOT NULL ORDER BY due_date,id LIMIT 10""")).mappings())}


@router.get("/reminders")
def reminders(request:Request,offset:int=Query(0,ge=0)):
    with database().begin() as conn:
        session(conn,request)
        return list(conn.execute(text("""WITH due AS (
            SELECT id,title,kind,due_date FROM devvault.work_item WHERE kind IN ('task','maintenance') AND status<>'Complete'
            UNION ALL SELECT id,title,'Credential expiry',expires_on FROM devvault.vault_entry WHERE NOT archived
            UNION ALL SELECT id,title,'Credential rotation',rotated_on+rotation_days FROM devvault.vault_entry WHERE NOT archived
            UNION ALL SELECT a.id,a.name,e.key,
                CASE WHEN e.value ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND pg_input_is_valid(e.value,'date') THEN e.value::date END
            FROM devvault.asset a CROSS JOIN LATERAL jsonb_each_text(a.details) e WHERE
              (a.kind='domain' AND e.key IN ('expiry','renewal','ssl_expiry')) OR
              (a.kind='platform' AND e.key IN ('renewal_date','subscription_end')) OR
              (a.kind='database' AND e.key='next_backup'))
            SELECT * FROM due WHERE due_date<=CURRENT_DATE+30 ORDER BY due_date,id,kind LIMIT 100 OFFSET :o"""),{"o":offset}).mappings())


@router.get("/search")
def search(request:Request,q:str=Query(min_length=1,max_length=200),offset:int=Query(0,ge=0)):
    with database().begin() as conn:
        session(conn,request)
        return list(conn.execute(text("""SELECT * FROM (
            SELECT id,'project' AS kind,name FROM devvault.project WHERE NOT archived
            UNION ALL SELECT id,kind,name FROM devvault.asset
            UNION ALL SELECT id,kind,title FROM devvault.work_item) items
            WHERE to_tsvector('simple',name) @@ plainto_tsquery('simple',:q)
               OR strpos(lower(name),lower(:q))>0 ORDER BY name,kind,id LIMIT 50 OFFSET :o"""),dict(q=q,o=offset)).mappings())


def csv_cell(value):
    if isinstance(value,str) and (value.lstrip().startswith(("=","+","-","@")) or value.startswith(("\t","\r","\n"))):
        return "'"+value
    return value


@router.get("/reports/projects.csv")
def projects_csv(request:Request):
    with database().begin() as conn:
        session(conn,request)
        columns=["code","name","category","status","archived","created_at"]
        out=io.StringIO(newline="")
        writer=csv.writer(out)
        writer.writerow(columns)
        for row in conn.execute(text("SELECT code,name,category,status,archived,created_at FROM devvault.project ORDER BY code")):
            writer.writerow([csv_cell(value) for value in row])
        return Response(out.getvalue(),media_type="text/csv",headers={"Content-Disposition":'attachment; filename="devvault-projects.csv"'})


report_queries={
    "projects":"SELECT code,name,category,status,archived,created_at FROM devvault.project ORDER BY code",
    "assets":"SELECT kind,name,created_at,modified_at FROM devvault.asset ORDER BY kind,name",
    "tasks":"SELECT title,status,priority,due_date FROM devvault.work_item WHERE kind='task' ORDER BY due_date NULLS LAST,title",
    "rotation":"SELECT title,category,expires_on,rotated_on+rotation_days AS rotation_due FROM devvault.vault_entry WHERE NOT archived ORDER BY title",
    "security":"SELECT action,happened_at FROM devvault.auth_event ORDER BY happened_at DESC",
    "maintenance":"SELECT title,status,priority,due_date,recurrence_days FROM devvault.work_item WHERE kind='maintenance' ORDER BY due_date,title",
    "history":"SELECT p.code,p.name,v.revision,v.recorded_at FROM devvault.project_version v JOIN devvault.project p ON p.id=v.project_id ORDER BY v.recorded_at DESC",
    "backups":"SELECT action,happened_at FROM devvault.auth_event WHERE action IN ('database_backup_verified','database_restored') ORDER BY happened_at DESC",
    "dependencies":"""SELECT a.name AS repository,d.source,x->>'name' AS dependency,x->>'version' AS version,
        x->>'kind' AS evidence,d.captured_at FROM devvault.dependency_inventory d JOIN devvault.asset a ON a.id=d.repo_id
        CROSS JOIN LATERAL jsonb_array_elements(d.inventory) x ORDER BY repository,d.source,dependency""",
    "costs":"SELECT kind,name,details->>'cost' AS cost,details->>'currency' AS currency FROM devvault.asset WHERE kind IN ('platform','domain') AND details ? 'cost' ORDER BY currency,name",
}
for report_name,kind in (("technologies","technology"),("repositories","repository"),("platforms","platform"),("emails","email"),("databases","database"),("domains","domain")):
    report_queries[report_name]=f"""SELECT a.name,p.code AS project,p.name AS project_name FROM devvault.asset a
        LEFT JOIN devvault.project_asset pa ON pa.asset_id=a.id LEFT JOIN devvault.project p ON p.id=pa.project_id
        WHERE a.kind='{kind}' ORDER BY a.name,p.code"""


def export_report(columns,rows,format,title):
    if format=="csv":
        output=io.StringIO(newline="")
        writer=csv.writer(output)
        writer.writerow(columns)
        writer.writerows([csv_cell(value) for value in row] for row in rows)
        return output.getvalue().encode("utf-8-sig"),"text/csv"
    output=io.BytesIO()
    if format=="xlsx":
        from openpyxl import Workbook
        from openpyxl.cell import WriteOnlyCell
        workbook=Workbook(write_only=True)
        sheet=workbook.create_sheet(title)
        sheet.freeze_panes="A2"
        sheet.append(columns)
        for row in rows:
            values=[]
            for value in row:
                if isinstance(value,datetime) and value.tzinfo:
                    value=value.isoformat()
                cell=WriteOnlyCell(sheet,value=value)
                if isinstance(value,str):
                    cell.data_type="s"
                values.append(cell)
            sheet.append(values)
        workbook.save(output)
        return output.getvalue(),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import landscape,A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import SimpleDocTemplate,Paragraph,LongTable,TableStyle
    styles=getSampleStyleSheet()
    document=SimpleDocTemplate(output,pagesize=landscape(A4),leftMargin=30,rightMargin=30,topMargin=30,bottomMargin=30)
    contents=[Paragraph("DevVault · "+title,styles["Title"])]
    data=[columns]+[[Paragraph(escape(str(value)) if value is not None else "",styles["BodyText"]) for value in row] for row in rows]
    table=LongTable(data,colWidths=[document.width/len(columns)]*len(columns),repeatRows=1,splitInRow=1)
    table.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),colors.HexColor("#172033")),
        ("TEXTCOLOR",(0,0),(-1,0),colors.white),("VALIGN",(0,0),(-1,-1),"TOP"),
        ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white,colors.HexColor("#F5F7FA")])]))
    document.build(contents+[table])
    return output.getvalue(),"application/pdf"


@router.get("/exports/{report}.{format}")
def export(report:str,format:Literal["csv","xlsx","pdf"],request:Request):
    with database().begin() as conn:
        session(conn,request)
        if report not in report_queries:
            raise HTTPException(404,"Report unavailable")
        result=conn.execute(text(report_queries[report]))
        payload,mime=export_report(list(result.keys()),result,format,report.title())
    return Response(payload,media_type=mime,headers={"Content-Disposition":f'attachment; filename="devvault-{report}.{format}"'})
