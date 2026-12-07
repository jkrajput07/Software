import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import time
from urllib.request import urlopen
from urllib.error import URLError

from psycopg import connect


def test_migration_from_missing_schema(tmp_path, monkeypatch):
    """Use a fresh loopback-only cluster with synthetic passwords."""
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        web_port = str(listener.getsockname()[1])
    monkeypatch.setenv('DEVVAULT_HTTP_PORT', web_port)
    monkeypatch.setitem(globals(), 'app_url', 'http://127.0.0.1:' + web_port)
    cluster = tmp_path / "cluster"
    password = secrets.token_urlsafe(32)
    password_file = tmp_path / "bootstrap-password"
    password_file.write_text(password + "\n", encoding="ascii")
    subprocess.run(["initdb", "-D", cluster, "-U", "postgres", "-A", "scram-sha-256",
                    "--pwfile", password_file, "--no-locale", "-E", "UTF8"],
                   check=True, capture_output=True)
    password_file.unlink()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    subprocess.run(["pg_ctl", "-D", cluster, "-l", tmp_path / "postgres.log",
                    "-o", f"-h 127.0.0.1 -p {port}", "-w", "start"], check=True)
    try:
        with connect(host="127.0.0.1", port=port, user="postgres", password=password,
                     dbname="postgres", autocommit=True) as admin:
            admin.execute("CREATE ROLE devvault_test_owner")
            admin.execute("CREATE ROLE devvault_test_app LOGIN PASSWORD '" + password + "'")
            admin.execute("CREATE ROLE devvault_migrator LOGIN NOINHERIT PASSWORD '" + password + "'")
            admin.execute("GRANT devvault_test_owner TO devvault_migrator")
            admin.execute("CREATE DATABASE devvault_test OWNER devvault_test_owner")
            admin.execute("GRANT CONNECT ON DATABASE devvault_test TO devvault_migrator")
        from alembic import command
        from alembic.config import Config
        from alembic.script import ScriptDirectory
        from sqlalchemy import URL
        config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
        config.attributes["migration_url"] = URL.create("postgresql+psycopg", username="devvault_migrator",
            password=password, host="127.0.0.1", port=port, database="devvault_test")
        command.upgrade(config, "head")
        command.upgrade(config, "head")
        if os.getenv("DEVVAULT_TEST_CLEAN_SETUP")=="1":
            verify_clean_setup(tmp_path,port,password)
        with connect(host="127.0.0.1", port=port, user="postgres", password=password,
                     dbname="devvault_test") as db:
            assert db.execute("SELECT version_num FROM devvault.alembic_version").fetchone() == (ScriptDirectory.from_config(config).get_current_head(),)
            assert db.execute("SELECT has_table_privilege('devvault_test_app','devvault.project','INSERT'), "
                              "has_table_privilege('devvault_test_app','devvault.alembic_version','UPDATE')"
                              ).fetchone() == (True, False)
        app_env = dict(os.environ, DEVVAULT_DB_PORT=str(port), DEVVAULT_DB_NAME="devvault_test",
                       DEVVAULT_DB_USER="devvault_test_app", DEVVAULT_DB_PASSWORD=password,
                       DEVVAULT_PROCESS_DIR=str(tmp_path / "process"))
        secret,recovery,browser_code = enroll_synthetic_owner(app_env,password)
        import json
        process_dir=Path(app_env["DEVVAULT_PROCESS_DIR"])
        process_dir.mkdir(exist_ok=True)
        (process_dir/"database-targets.json").write_text(json.dumps([{
            "host":"127.0.0.1","database":"devvault_test","port":port,"username":"devvault_test_app"}]),encoding="utf8")
        for iteration in range(2):
            process = subprocess.Popen(["cmd.exe","/d","/c","start.bat"], env=app_env)
            try:
                deadline = time.monotonic() + 15
                while True:
                    assert process.poll() is None, "DevVault exited during startup"
                    try:
                        with urlopen(app_url+"/api/v1/health", timeout=1) as response:
                            assert response.read() == b'{"status":"ready"}'
                        break
                    except (URLError, TimeoutError):
                        if time.monotonic() >= deadline:
                            raise
                        time.sleep(.2)
                with urlopen(app_url+"/", timeout=2) as response:
                    assert b"<title>DevVault</title>" in response.read()
                    assert response.headers["X-Content-Type-Options"] == "nosniff"
                if iteration == 0:
                    verify_browser_flow(password,browser_code)
                    verify_auth_flow(password,secret,recovery,port)
                subprocess.run(["cmd.exe","/d","/c","stop.bat"], env=app_env,
                               check=True, timeout=25)
                assert process.wait(timeout=5) == 0
            finally:
                if process.poll() is None:
                    subprocess.run(["cmd.exe","/d","/c","stop.bat"], env=app_env, timeout=25)
                    process.terminate()
                    process.wait(timeout=10)
        verify_backup_restore(port,password,tmp_path)
        if os.getenv("DEVVAULT_TEST_PERFORMANCE")=="1":
            measure_project_queries(port,password)
    finally:
        subprocess.run(["pg_ctl", "-D", cluster, "-m", "fast", "-w", "stop"], check=True)


def verify_clean_setup(tmp_path,port,password):
    import shutil
    root=Path(__file__).resolve().parents[1]
    checkout=tmp_path/"fresh checkout"
    checkout.mkdir()
    for name in ("setup.bat","alembic.ini"):
        shutil.copy2(root/name,checkout/name)
    for name in ("backend","frontend","scripts"):
        shutil.copytree(root/name,checkout/name,ignore=shutil.ignore_patterns("node_modules","dist","__pycache__"))
    with connect(host="127.0.0.1",port=port,user="postgres",password=password,dbname="postgres",autocommit=True) as db:
        db.execute("CREATE ROLE devvault_owner")
        db.execute("CREATE ROLE devvault_app LOGIN")
        db.execute("GRANT devvault_owner TO devvault_migrator")
        db.execute("CREATE DATABASE devvault OWNER devvault_owner")
        db.execute("GRANT CONNECT ON DATABASE devvault TO devvault_migrator")
    credentials=tmp_path/"synthetic-pgpass"
    credentials.write_text(f"127.0.0.1:{port}:*:devvault_migrator:{password}\n",encoding="ascii")
    try:
        result=subprocess.run(["cmd.exe","/d","/c","setup.bat"],cwd=checkout,stdin=subprocess.DEVNULL,
            capture_output=True,text=True,timeout=300,env=dict(os.environ,DEVVAULT_PYTHON=sys._base_executable,
            DEVVAULT_DB_PORT=str(port),PGPASSFILE=str(credentials)))
        assert result.returncode==0,result.stdout[-2000:]+result.stderr[-2000:]
        assert all(f"{name}: verified " in result.stdout for name in ("devvault","devvault_test"))
        assert (checkout/"frontend/dist/index.html").is_file()
    finally:
        credentials.unlink(missing_ok=True)


def measure_project_queries(port,password):
    from statistics import median
    from backend.projects import project_view
    with connect(host="127.0.0.1",port=port,user="postgres",password=password,dbname="devvault_test") as conn:
        conn.execute("""INSERT INTO devvault.project(code,name,category) SELECT 'PERF-'||i,'Fixture '||i,
            CASE WHEN i%3=0 THEN 'Web app' ELSE 'API' END FROM generate_series(1,10000) i""")
        conn.execute("ANALYZE devvault.project")
        queries={"browse":project_view+" WHERE NOT archived AND category='Web app' ORDER BY name,id LIMIT 50",
                 "title_search":"SELECT id,name FROM devvault.project WHERE NOT archived AND (to_tsvector('simple',name) "
                    "@@ plainto_tsquery('simple','1071') OR strpos(lower(name),'1071')>0) ORDER BY name,id LIMIT 50"}
        for name,sql in queries.items():
            durations=[]
            for _ in range(7):
                before=time.perf_counter()
                assert conn.execute(sql).fetchall()
                durations.append((time.perf_counter()-before)*1000)
            print(f"10,000 synthetic projects, {name}: median {median(durations):.2f} ms, max {max(durations):.2f} ms")
        conn.rollback()


def enroll_synthetic_owner(env,password):
    from unittest.mock import patch
    from urllib.parse import urlparse,parse_qs
    import pyotp
    import pytest
    from scripts import enroll
    from backend.db import database
    uri=[]
    codes=[]
    def answer(prompt):
        if prompt.startswith("Scan QR"):
            secret=parse_qs(urlparse(uri[0]).query)["secret"][0]
            return pyotp.TOTP(secret).now()
        return password
    with patch.dict(os.environ,env), patch.object(sys.stdin,"isatty",return_value=True), \
         patch.object(sys.stdout,"isatty",return_value=True), patch("builtins.input",side_effect=["tester","owner@example.test"]), \
         patch.object(enroll.getpass,"getpass",side_effect=answer), patch.object(enroll.qrcode.QRCode,"add_data",side_effect=uri.append), \
         patch.object(enroll.qrcode.QRCode,"print_ascii"), patch("builtins.print",side_effect=codes.append):
        database.cache_clear()
        try:
            enroll.main()
            with pytest.raises(SystemExit,match="already enrolled"):
                enroll.main()
        finally:
            database().dispose()
            database.cache_clear()
    issued=codes[-1].splitlines()
    assert len(set(issued))==8
    return parse_qs(urlparse(uri[0]).query)["secret"][0],issued[0],issued[1]


def verify_auth_flow(password,secret,recovery,port):
    import httpx
    import pyotp
    with httpx.Client(base_url=app_url+"/api/v1/auth/",trust_env=False) as client:
        assert client.get("me").status_code == 401
        verify_private_routes(client,{})
        def login():
            reply = client.post("login",json={"identifier":"tester","password":password},
                                headers={"x-devvault-request":"1"})
            assert reply.json()["state"] == "mfa_pending"
            return {"x-csrf-token":reply.json()["csrf"]}
        pending = login()
        assert client.get("me").status_code == 401
        verify_private_routes(client,pending)
        # Enrollment consumed its time step; wait for the next real authenticator code.
        with connect(host="127.0.0.1",port=port,user="postgres",password=password,dbname="devvault_test") as db:
            last_step=db.execute("SELECT last_step FROM devvault.owner_account").fetchone()[0]
        time.sleep(max(0,(last_step+1)*30-time.time()+0.05))
        code = pyotp.TOTP(secret).now()
        assert client.post("verify",json={"code":code}).status_code == 403
        verified = client.post("verify",json={"code":code},headers=pending)
        assert verified.json()["state"] == "authenticated"
        assert client.get("me").json()["username"] == "tester"
        vault = app_url+"/api/v1/vault/"
        headers = {"x-csrf-token":verified.json()["csrf"]}
        verify_project_crud(client,headers)
        if os.getenv("DEVVAULT_TEST_PUBLIC_GITHUB")=="1":
            github=app_url+"/api/v1/repositories/github/"
            assert client.post(github+"discover",json={"owner":"octocat"},headers=headers).json()["rows"]
            selected={"owner":"octocat","repository":"Hello-World"}
            imported=client.post(github+"import",json=selected,headers=headers)
            assert imported.is_success
            assert client.post(github+"import",json=selected,headers=headers).status_code==409
        master = {"passphrase":"synthetic separate master key"}
        assert client.get(vault+"entries").status_code == 423
        assert client.post(vault+"initialize",json=master,headers=headers).status_code == 409
        assert client.post(vault+"unlock",json=master,headers=headers).is_success
        recovery_key=client.post(vault+"recovery-key",json=master,headers=headers).json()["recovery_key"]
        recovery_body={"recovery_key":recovery_key,"replacement":master["passphrase"]}
        assert client.post(vault+"recover",json=recovery_body,headers=headers).is_success
        assert client.post(vault+"recover",json=recovery_body,headers=headers).status_code==403
        assert client.post(vault+"unlock",json=master,headers=headers).is_success
        attachment_url=app_url+"/api/v1/attachments"
        attachment=client.post(attachment_url,params={"filename":"test notes.txt","encrypted":"true"},
            content=b"synthetic attachment",headers=headers).json()["id"]
        generated = client.post(vault+"generate",headers=headers).json()["password"]
        assert len(generated)>=32
        for title in ("first","second"):
            assert client.post(vault+"entries",headers=headers,json={"title":title,"category":"Website password",
                                "fields":{"password":"short"}}).is_success
        check = client.post(vault+"password-check",headers=headers)
        assert len(check.json()) == 2 and all(item["weak"] and item["reused"] for item in check.json())
        assert "short" not in check.text
        fields = {"api_key":"synthetic-sensitive-value"}
        entry = client.post(vault+"entries",headers=headers,json={"title":"Fixture","category":"API","fields":fields}).json()["id"]
        db_entry=client.post(vault+"entries",headers=headers,json={"title":"Read-only probe","category":"Database",
            "fields":{"password":password}}).json()["id"]
        db_catalog=app_url+"/api/v1/assets/database"
        target={"name":"Allowed local target","details":{"host":"127.0.0.1","port":str(port),"engine":"PostgreSQL",
                "username":"devvault_test_app","database":"devvault_test"},"credentials":[db_entry]}
        db_asset=client.post(db_catalog,json=target,headers=headers).json()["id"]
        assert client.post(db_catalog+"/"+db_asset+"/connection-test",json={"credential_id":db_entry},headers=headers).json()=={"connected":True}
        fields["notes"]="synthetic encrypted note"
        assert client.patch(vault+"entries/"+entry+"/field",headers=headers,json={
            "name":"notes","value":fields["notes"],"credential_rotated":False}).is_success
        from datetime import date,timedelta
        metadata={"tags":["demo","demo"],"favorite":True,"archived":False,"rotation_days":90,
                  "expires_on":str(date.today()+timedelta(days=2)),"projects":[]}
        assert client.put(vault+"entries/"+entry+"/metadata",headers=headers,json=metadata).is_success
        assert any(row["id"]==entry for row in client.get(vault+"reminders").json())
        metadata["archived"]=True
        assert client.put(vault+"entries/"+entry+"/metadata",headers=headers,json=metadata).is_success
        assert all(row["id"]!=entry for row in client.get(vault+"reminders").json())
        assert fields["api_key"] not in client.get(vault+"entries").text
        assert client.post(vault+"rotate",headers=headers,json=master).is_success
        assert client.get(vault+"entries").status_code == 423
        assert client.post(vault+"unlock",json=master,headers=headers).is_success
        assert client.post(vault+"entries/"+entry+"/reveal",headers=headers).json() == fields
        download=client.post(attachment_url+"/"+attachment+"/download",headers=headers)
        assert download.content==b"synthetic attachment"
        assert download.headers["Content-Disposition"].startswith("attachment;")
        assert client.get("security").json()["mfa"]
        assert client.post("logout",headers={"x-csrf-token":verified.json()["csrf"]}).is_success
        assert client.get("me").status_code == 401
        pending = login()
        assert client.post("verify",json={"code":code},headers=pending).status_code == 401
        # Simulate a restored database whose original Windows DPAPI user key is unavailable.
        with connect(host="127.0.0.1",port=port,user="postgres",password=password,dbname="devvault_test") as db:
            db.execute("UPDATE devvault.owner_account SET factor=%s",(b"unavailable on this machine",))
        recovered = client.post("verify",json={"code":recovery},headers=pending)
        assert recovered.is_success
        from urllib.parse import urlparse,parse_qs
        recovery_headers={"x-csrf-token":recovered.json()["csrf"]}
        settings=client.get("preferences").json()
        settings.update(idle_minutes=10,timezone="Asia/Kolkata",currency="INR")
        assert client.put("preferences",json=settings,headers=recovery_headers).json()==settings
        factor=client.post("factor-change",json={"current":password},headers=recovery_headers).json()
        assert factor["matrix"] and len(factor["matrix"])==len(factor["matrix"][0])
        seed=parse_qs(urlparse(factor["provisioning_uri"]).query)["secret"][0]
        changed=client.post("factor-change/confirm",json={"code":pyotp.TOTP(seed).now()},headers=recovery_headers)
        assert changed.json()["state"]=="unauthenticated"
        assert client.get("me").status_code==401
        recovered=client.post("verify",json={"code":changed.json()["recovery_codes"][0]},headers=login())
        assert recovered.is_success
        original_password = password
        password = secrets.token_urlsafe(32)
        assert client.post("password",json={"current":original_password,"replacement":password},
                           headers={"x-csrf-token":recovered.json()["csrf"]}).is_success
        assert client.get("me").status_code == 401
        assert client.post("login",json={"identifier":"tester","password":original_password},
                           headers={"x-devvault-request":"1"}).status_code == 401
        verify_authenticator_browser(password,changed.json()["recovery_codes"][1])
        pending = login()
        with connect(host="127.0.0.1",port=port,user="postgres",password=original_password,dbname="devvault_test") as db:
            db.execute("UPDATE devvault.auth_session SET touched=now()-interval '16 minutes'")
        assert client.post("verify",json={"code":recovery},headers=pending).status_code == 401
        pending = login()
        assert client.post("verify",json={"code":recovery},headers=pending).status_code == 401
        for _ in range(6):
            assert client.post("verify",json={"code":"invalid"},headers=pending).status_code == 401
        assert client.post("verify",json={"code":"invalid"},headers=pending).status_code == 429


def verify_private_routes(client,headers):
    from uuid import uuid4
    from backend.main import app
    import re
    item=str(uuid4())
    phrase="synthetic verification phrase"
    source={"owner":"octocat","repository":"Hello-World"}
    manifest={"filename":"package.json","content":"{}"}
    payloads={
        "AccountSource":{"owner":"octocat"},"Activity":dict(source,section="branches"),"Asset":{"name":"sample"},
        "CurrentPassword":{"current":phrase},"OwnerProfile":{"current":phrase,"username":"sample","email":"sample@example.test"},"Entry":{"title":"sample","category":"custom","fields":{"secret":"synthetic"}},
        "Factor":{"code":"123456"},"FieldChange":{"name":"secret","value":"synthetic"},"GithubSource":source,
        "ImportRepository":source,"Item":{"title":"sample"},"Manifest":manifest,"Metadata":{"favorite":False,"archived":False,
        "tags":[],"projects":[],"expires_on":None,"rotation_days":None},"Passphrase":{"passphrase":phrase},
        "PasswordChange":{"current":phrase,"replacement":phrase},"Preferences":{"idle_minutes":15,"timezone":"UTC","currency":"USD","date_format":"YYYY-MM-DD","notifications":False},
        "Probe":{"credential_id":item},"Project":{"name":"sample","code":"TEST"},"Recovery":{"recovery_key":"0"*64,"replacement":phrase},
        "Replacement":{"passphrase":phrase,"replacement":phrase},"ReviewedManifest":dict(manifest,relative_path="package.json",expected_revision=1)}
    for path,methods in app.openapi()["paths"].items():
        if path in {"/api/v1/health","/api/v1/auth/login","/api/v1/auth/verify","/api/v1/auth/logout"}:
            continue
        names={"kind":"task" if "/work/" in path else "technology","section":"files","report":"projects","format":"csv"}
        route=re.sub(r"{(\w+)}",lambda m:names.get(m[1],item),path)
        for method,spec in methods.items():
            body=spec.get("requestBody",{}).get("content",{}).get("application/json",{}).get("schema",{})
            options={"json":payloads[body["$ref"].split("/")[-1]]} if "$ref" in body else {}
            response=client.request(method,app_url+""+route,headers=headers,
                params={"revision":1,"q":"sample","filename":"sample.txt"},**options)
            assert response.status_code==401,(method,path,response.status_code)


def verify_project_crud(client,headers):
    url = app_url+"/api/v1/projects"
    body = {"name":"Issue tracker","code":"TRACK","category":"Web app","details":{"framework":"React"}}
    project = client.post(url,json=body,headers=headers).json()
    assert project["revision"] == 1
    assert client.post(url,json=body,headers=headers).status_code == 409
    item = url+"/"+project["id"]
    assert client.get(item).json()["details"] == body["details"]
    repositories=app_url+"/api/v1/assets/repository"
    repo=client.post(repositories,json={"name":"Browser code","projects":[project["id"]]},headers=headers).json()
    reviewed={"filename":"package.json","content":'{"dependencies":{"example":"1.2.3"}}',
              "relative_path":"ui/package.json","expected_revision":1}
    inventory=app_url+"/api/v1/repositories/"+repo["id"]+"/dependencies"
    assert client.post(inventory,json=reviewed,headers=headers).json()["dependencies"]==1
    assert client.post(inventory,json=reviewed,headers=headers).status_code==409
    assert client.get(item+"/sections/dependencies").json()[0]["name"]=="example 1.2.3 · ui/package.json"
    maintenance=app_url+"/api/v1/work/maintenance"
    work={"title":"Review expiry","project_id":project["id"],"due_date":"2026-12-04","recurrence_days":7,
          "checklist":[{"label":"Review accounts","done":True}],"status":"Complete"}
    original=client.post(maintenance,json=work,headers=headers).json()
    assert client.put(maintenance+"/"+original["id"]+"?revision=1",json=work,headers=headers).is_success
    following=[r for r in client.get(maintenance).json() if r["previous_item"]==original["id"]]
    assert len(following)==1 and following[0]["due_date"]=="2026-12-11"
    assert following[0]["checklist"][0]["done"] is False
    assert client.get(app_url+"/api/v1/reminders").is_success
    doc_url=app_url+"/api/v1/work/document"
    doc={"title":"Build notes","project_id":project["id"],"body":"# Local build"}
    saved_doc=client.post(doc_url,json=doc,headers=headers).json()
    doc["body"]="# Revised build"
    doc_item=doc_url+"/"+saved_doc["id"]
    assert client.put(doc_item+"?revision=1",json=doc,headers=headers).json()["revision"]==2
    assert len(client.get(doc_item+"/versions").json())==2
    assert client.get(app_url+"/api/v1/search?q=Build").json()[0]["kind"]=="document"
    assert client.get(app_url+"/api/v1/dashboard").json()["projects"]==2
    assert "TRACK" in client.get(app_url+"/api/v1/reports/projects.csv").text
    assets=app_url+"/api/v1/assets/technology"
    asset={"name":"React","details":{"declared_version":"19.x"},"projects":[project["id"]]}
    saved=client.post(assets,json=asset,headers=headers).json()
    assert next(row for row in client.get(assets).json() if row["id"]==saved["id"])["projects"]==[project["id"]]
    asset["details"]["resolved_version"]="19.1.0"
    assert client.put(assets+"/"+saved["id"]+"?revision=1",json=asset,headers=headers).json()["revision"]==2
    assert client.delete(assets+"/"+saved["id"]+"?revision=2",headers=headers).is_success
    body.update(archived=True,favorite=True,tags=["internal"])
    body["details"]["custom_fields"]=[{"label":"Budget","kind":"number","value":"invalid"}]
    assert client.put(item+"?revision=1",json=body,headers=headers).status_code==422
    body["details"]["custom_fields"][0]["value"]=12
    assert client.put(item+"?revision=1",json=body,headers=headers).json()["revision"] == 2
    assert client.put(item+"?revision=1",json=body,headers=headers).status_code == 409
    assert all(record["id"] != project["id"] for record in client.get(url).json())
    assert client.get(url+"?archived=true&favorite=true").json()[0]["code"] == "TRACK"
    assert len(client.get(item+"/versions").json()) == 2
    assert client.get(item).json()["tags"]==["internal"]
    assert client.delete(item+"?revision=2",headers=headers).is_success
    assert client.get(item).status_code == 404


def verify_authenticator_browser(password,code):
    from urllib.parse import parse_qs,urlparse
    import pyotp
    from playwright.sync_api import sync_playwright,expect
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(channel="msedge",headless=True)
        try:
            page=browser.new_page()
            page.goto(app_url+"/")
            page.get_by_label("Username or email").fill("tester")
            page.get_by_label("Password",exact=True).fill(password)
            page.get_by_role("button",name="Sign in",exact=True).click()
            page.get_by_label("Authenticator or recovery code").fill(code)
            page.get_by_role("button",name="Verify",exact=True).click()
            page.get_by_role("button",name="Security",exact=True).click()
            page.get_by_text("Replace authenticator",exact=True).click()
            page.get_by_label("Confirm login password").fill(password)
            page.get_by_role("button",name="Set up new authenticator").click()
            canvas=page.locator("canvas")
            expect(canvas).to_be_visible()
            decoder=(Path(__file__).resolve().parents[1]/"frontend/node_modules/jsqr/dist/jsQR.js").read_text(encoding="utf8")
            page.evaluate(decoder)
            uri=canvas.evaluate("""c=>{const image=c.getContext('2d').getImageData(0,0,c.width,c.height);
                return jsQR(image.data,c.width,c.height).data}""")
            seed=parse_qs(urlparse(uri).query)["secret"][0]
            page.get_by_label("New authenticator code").fill(pyotp.TOTP(seed).now())
            page.get_by_role("button",name="Confirm and replace recovery codes").click()
            expect(page.get_by_role("heading",name="Save your recovery codes")).to_be_visible()
            assert len(set(page.locator("pre").inner_text().splitlines()))==8
            page.get_by_role("button",name="Saved · return to sign-in").click()
            expect(page.get_by_role("heading",name="Owner sign-in")).to_be_visible()
        finally:
            browser.close()


def verify_browser_flow(password,code):
    from playwright.sync_api import sync_playwright, expect
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge",headless=True)
        try:
            page = browser.new_page(viewport={"width":1024,"height":768})
            page.goto(app_url+"/")
            axe_source=(Path(__file__).resolve().parents[1]/"frontend/node_modules/axe-core/axe.min.js").read_text(encoding="utf8")
            page.evaluate(axe_source)
            def accessibility():
                findings=page.evaluate("""async () => (await axe.run(document, {
                    runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}
                })).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
                assert findings==[],findings
            accessibility()
            page.get_by_label("Username or email").fill("tester")
            page.get_by_label("Password",exact=True).fill(password)
            page.get_by_role("button",name="Sign in",exact=True).click()
            expect(page.get_by_role("heading",name="Verify your identity")).to_be_visible()
            expect(page.get_by_role("heading",name="Projects")).to_have_count(0)
            page.get_by_label("Authenticator or recovery code").fill(code)
            page.get_by_role("button",name="Verify",exact=True).click()
            expect(page.get_by_role("button",name="Technical assets",exact=True)).to_be_visible()
            page.reload()
            expect(page.get_by_role("button",name="Technical assets",exact=True)).to_be_visible()
            page.evaluate(axe_source)
            page.get_by_role("button",name="Technical assets",exact=True).click()
            accessibility()
            page.get_by_role("button",name="Add asset").click()
            page.get_by_label("Asset name").fill("Edge browser asset")
            page.get_by_role("button",name="Save asset").click()
            expect(page.get_by_role("button",name="Edge browser asset")).to_be_visible()
            page.get_by_role("button",name="Tasks and documents",exact=True).click()
            page.get_by_role("button",name="New task").click()
            page.get_by_label("Record title").fill("Browser task")
            page.get_by_role("button",name="Save task").click()
            expect(page.get_by_role("button",name="Browser task")).to_be_visible()
            page.get_by_role("button",name="Projects",exact=True).click()
            page.get_by_role("button",name="New project").click()
            page.get_by_label("code",exact=True).fill("BROWSER")
            page.get_by_label("name",exact=True).fill("Browser test")
            page.get_by_role("button",name="Save project").click()
            expect(page.get_by_role("button",name="Browser test")).to_be_visible()
            page.get_by_role("button",name="Dashboard",exact=True).click()
            page.get_by_label("Search workspace").fill("Browser test")
            page.get_by_role("button",name="Search",exact=True).click()
            expect(page.get_by_role("cell",name="Browser test",exact=True)).to_be_visible()
            page.get_by_text("Analytics",exact=True).click()
            expect(page.get_by_text("Project creation by month",exact=True)).to_be_visible()
            page.get_by_role("button",name="Projects",exact=True).click()
            page.set_viewport_size({"width":390,"height":844})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            accessibility()
            page.set_viewport_size({"width":1024,"height":768})
            page.get_by_role("button",name="Vault",exact=True).click()
            page.get_by_label("Vault master passphrase").fill("synthetic separate master key")
            page.get_by_role("button",name="Create vault").click()
            page.get_by_label("Title",exact=True).fill("Browser credential")
            page.get_by_label("Category",exact=True).fill("API")
            page.get_by_label("Secret",exact=True).fill("browser-test-secret-value")
            page.get_by_role("button",name="Save credential").click()
            page.get_by_role("button",name="Reveal").click()
            expect(page.get_by_text("browser-test-secret-value",exact=True)).to_be_visible()
            expect(page.get_by_text("browser-test-secret-value",exact=True)).to_have_count(0,timeout=15000)
            page.get_by_text("Credential settings",exact=True).click()
            page.get_by_label("Field to update").fill("notes")
            page.get_by_label("New field value").fill("synthetic updated note")
            page.get_by_role("button",name="Update encrypted field").click()
            page.get_by_text("Vault keys",exact=True).click()
            page.get_by_label("Current master passphrase").fill("synthetic separate master key")
            page.get_by_role("button",name="Issue new offline key").click()
            offline=page.locator("output").inner_text()
            assert len(offline)==64
            page.get_by_role("button",name="Lock vault").click()
            expect(page.get_by_role("button",name="Unlock")).to_be_visible()
            page.get_by_text("Recover vault access",exact=True).click()
            page.get_by_label("Offline recovery key").fill(offline)
            page.get_by_label("New master passphrase",exact=True).fill("synthetic separate master key")
            page.get_by_role("button",name="Recover and consume key").click()
            expect(page.get_by_text("Vault recovered. Unlock with your new passphrase.")).to_be_visible()
            page.get_by_label("Vault master passphrase").fill("synthetic separate master key")
            page.get_by_role("button",name="Unlock",exact=True).click()
            expect(page.get_by_role("button",name="Lock vault")).to_be_visible()
            page.get_by_text("Vault keys",exact=True).click()
            page.get_by_label("Current master passphrase").fill("synthetic separate master key")
            page.get_by_role("button",name="Issue new offline key").click()
            pre_rotation_offline=page.locator("output").inner_text()
            assert len(pre_rotation_offline)==64
            page.get_by_label("Current master passphrase").fill("synthetic separate master key")
            page.once("dialog",lambda dialog:dialog.accept())
            page.get_by_role("button",name="Rotate encryption key").click()
            expect(page.get_by_role("button",name="Unlock",exact=True)).to_be_visible()
            page.get_by_text("Recover vault access",exact=True).click()
            page.get_by_label("Offline recovery key").fill(pre_rotation_offline)
            page.get_by_label("New master passphrase",exact=True).fill("synthetic separate master key")
            page.get_by_role("button",name="Recover and consume key").click()
            expect(page.get_by_role("alert").filter(has_text="Recovery key rejected")).to_be_visible()
            page.get_by_label("Vault master passphrase").fill("synthetic separate master key")
            page.get_by_role("button",name="Unlock",exact=True).click()
            page.get_by_role("button",name="Reveal").click()
            expect(page.get_by_text("browser-test-secret-value",exact=True)).to_be_visible()
            page.get_by_role("button",name="Security",exact=True).click()
            accessibility()
            page.get_by_label("Auto-lock after minutes").fill("20")
            page.get_by_label("Time zone").fill("Asia/Kolkata")
            page.get_by_label("Default currency").fill("INR")
            page.get_by_label("Date format").select_option("DD/MM/YYYY")
            page.get_by_role("button",name="Save preferences").click()
            expect(page.get_by_role("alert").filter(has_text="Preferences saved.")).to_be_visible()
            page.get_by_text("Owner profile",exact=True).click()
            page.get_by_label("Profile email").fill("owner-updated@example.test")
            page.get_by_label("Profile confirmation password").fill(password)
            page.get_by_role("button",name="Save profile").click()
            expect(page.get_by_role("alert").filter(has_text="Profile saved.")).to_be_visible()
            page.get_by_text("Recent security events",exact=True).click()
            expect(page.get_by_text("vault key rotated")).to_be_visible()
            page.get_by_label("Current password").fill(password)
            page.get_by_label("New password",exact=True).fill("different-synthetic-password-1")
            page.get_by_label("Confirm new password").fill("different-synthetic-password-2")
            page.get_by_role("button",name="Change password and sign out").click()
            expect(page.get_by_role("alert").filter(has_text="Password confirmation differs")).to_be_visible()
            page.get_by_role("button",name="Files",exact=True).click()
            page.get_by_label("File",exact=True).set_input_files({
                "name":"browser-notes.txt","mimeType":"text/plain","buffer":b"synthetic browser attachment"})
            page.get_by_role("button",name="Upload file").click()
            expect(page.get_by_role("status").filter(has_text="File saved.")).to_be_visible()
            with page.expect_download() as pending_download:
                page.get_by_role("button",name="Download",exact=True).click()
            downloaded=pending_download.value
            assert downloaded.suggested_filename=="browser-notes.txt"
            assert Path(downloaded.path()).read_bytes()==b"synthetic browser attachment"
            page.get_by_role("button",name="Lock and sign out").click()
            expect(page.get_by_role("heading",name="Owner sign-in")).to_be_visible()
            assert page.evaluate("localStorage.length + sessionStorage.length") == 0
        finally:
            browser.close()


def verify_backup_restore(port,password,tmp_path):
    from scripts.backup import archive,inspect
    from backend.vault_crypto import unwrap,unseal
    from backend.vault import context
    import json
    phrase=secrets.token_urlsafe(32)
    from scripts.scheduled_backup import write_config,run
    settings_file=tmp_path/"schedule"/"settings.dpapi"
    write_config(settings_file,dict(destination=str(tmp_path/"scheduled"),database="devvault_test",port=port,
                                    password=password,phrase=phrase,retain=1))
    first=run(settings_file)
    second=run(settings_file)
    assert not first.exists() and second.exists()
    assert phrase.encode() not in settings_file.read_bytes()
    if os.getenv("DEVVAULT_TEST_TASK_SCHEDULER")=="1":
        verify_windows_scheduler(settings_file,tmp_path)
    path=archive("devvault_test",port,password,tmp_path/"backups",phrase)
    manifest,dump=inspect(path,phrase)
    assert manifest["database"]=="devvault_test"
    assert b"browser-test-secret-value" not in path.read_bytes()
    args=dict(host="127.0.0.1",port=port,user="postgres",password=password)
    from scripts.restore import restore
    with connect(**args,dbname="devvault_test") as changed:
        changed.execute("UPDATE devvault.project SET name='Changed after backup' WHERE code='BROWSER'")
    safety=restore(path,phrase,password,tmp_path/"safety","RESTORE devvault_test",port)
    assert inspect(safety,phrase)[0]["database"]=="devvault_test"
    with connect(**args,dbname="devvault_test") as verified:
        assert verified.execute("SELECT name FROM devvault.project WHERE code='BROWSER'").fetchone()==("Browser test",)
        assert verified.execute("SELECT has_table_privilege('devvault_test_app','devvault.project','INSERT'),"
                                "has_table_privilege('devvault_test_app','devvault.alembic_version','UPDATE')").fetchone()==(True,False)
    with connect(**args,dbname="postgres",autocommit=True) as admin:
        admin.execute("CREATE DATABASE restore_check")
    subprocess.run(["pg_restore","--single-transaction","--exit-on-error","--no-owner","--no-acl",
                    "--host","127.0.0.1","--port",str(port),"--username","postgres","--dbname","restore_check"],
                   input=dump,env=dict(os.environ,PGPASSWORD=password),check=True)
    with connect(**args,dbname="restore_check") as restored:
        assert restored.execute("SELECT name FROM devvault.project WHERE code='BROWSER'").fetchone()==("Browser test",)
        assert restored.execute("SELECT count(*) FROM devvault.auth_session").fetchone()==(0,)
        salt,wrapped=restored.execute("SELECT salt,wrapped FROM devvault.vault_envelope").fetchone()
        key=unwrap("synthetic separate master key",salt,wrapped)
        entry,payload=restored.execute("SELECT id,payload FROM devvault.vault_entry WHERE title='Browser credential'").fetchone()
        assert json.loads(unseal(key,payload,context(entry)))["secret"]=="browser-test-secret-value"


def verify_windows_scheduler(config,tmp_path):
    """Register a unique test task, run a disposable backup, and remove the task."""
    from uuid import uuid4
    root=Path(__file__).resolve().parents[1]
    helper=tmp_path/"run_test_backup.py"
    marker=tmp_path/"scheduled-done.txt"
    helper.write_text(
        "import sys\nfrom pathlib import Path\n"
        f"sys.path.insert(0,{str(root)!r})\nfrom scripts.scheduled_backup import run\n"
        f"result=run(Path({str(config)!r}))\nPath({str(marker)!r}).write_text(str(result))\n",encoding="utf8")
    task="DevVault-QA-"+uuid4().hex
    action=subprocess.list2cmdline([sys.executable,str(helper)])
    subprocess.run(["schtasks","/Create","/TN",task,"/SC","DAILY","/ST","00:01","/IT","/TR",action],check=True)
    try:
        subprocess.run(["schtasks","/Run","/TN",task],check=True)
        deadline=time.monotonic()+45
        while not marker.exists():
            if time.monotonic()>deadline:
                raise AssertionError("Scheduled backup did not finish within 45 seconds")
            time.sleep(.5)
        result=Path(marker.read_text())
        assert result.is_file() and result.parent==tmp_path/"scheduled"
    finally:
        subprocess.run(["schtasks","/Delete","/TN",task,"/F"],check=True)
