from backend.repository import Manifest, inventory
import pytest


def test_lockfile_resolved_versions():
    data = '{"packages":{"":{"name":"root"},"node_modules/@scope/pkg":{"version":"2.1.0"}}}'
    assert inventory(Manifest(filename="package-lock.json",content=data)) == [
        {"name":"@scope/pkg","version":"2.1.0","kind":"resolved","source":"package-lock.json"}]


def test_private_locator_is_omitted():
    data = '{"dependencies":{"pkg":"https://user:synthetic@example.test/pkg"}}'
    assert inventory(Manifest(filename="package.json",content=data))[0]["version"] is None


def test_rust_dependency_object():
    data = '[dependencies]\nserde = {version="1.0",features=["derive"]}'
    assert inventory(Manifest(filename="Cargo.toml",content=data))[0]["version"]=="1.0"


def test_python_direct_reference():
    data = '[project]\ndependencies = ["sample @ https://example.test/private", "fastapi>=0.120"]'
    items = inventory(Manifest(filename="pyproject.toml",content=data))
    assert [item["version"] for item in items] == [">=0.120",None]


@pytest.mark.parametrize("filename,content,name,version",[
    ("composer.json",'{"require":{"vendor/pkg":"^1.0"}}',"vendor/pkg","^1.0"),
    ("composer.lock",'{"packages":[{"name":"vendor/pkg","version":"1.0"}]}',"vendor/pkg","1.0"),
    ("Cargo.lock",'[[package]]\nname="serde"\nversion="1.0"',"serde","1.0"),
    ("go.mod","require (\n example.org/dep v1.0.0\n)","example.org/dep","v1.0.0"),
    ("Gemfile.lock","    rake (13.0.6)","rake","13.0.6"),
    ("pubspec.lock",'packages:\n  collection:\n    version: "1.19.0"',"collection","1.19.0"),
    ("Dockerfile","FROM node:22 AS build","node","22"),
    ("pom.xml","<project><dependencies><dependency><groupId>org.example</groupId><artifactId>core</artifactId><version>1</version></dependency></dependencies></project>","org.example:core","1"),
    ("project.csproj",'<Project><ItemGroup><PackageReference Include="Sample" Version="2"/></ItemGroup></Project>',"Sample","2"),
    ("requirements.txt","sample>=2","sample",">=2"),
])
def test_manifest_inventory(filename,content,name,version):
    assert [(r["name"],r["version"]) for r in inventory(Manifest(filename=filename,content=content))]==[(name,version)]


def test_windows_scan_ignores_non_manifest_files(tmp_path):
    from scripts.scan_repository import scan
    (tmp_path/"package.json").write_text('{"dependencies":{"sample":"2"}}')
    (tmp_path/".env").write_text("synthetic excluded fixture")
    result=scan(tmp_path)
    assert result["partial"] is False
    assert [r["file"] for r in result["findings"]]==["package.json"]


def test_windows_scan_detects_frameworks_routes_languages_and_markers(tmp_path):
    from scripts.scan_repository import scan
    (tmp_path/"frontend").mkdir()
    (tmp_path/"backend").mkdir()
    (tmp_path/"migrations").mkdir()
    (tmp_path/"tests").mkdir()
    (tmp_path/"node_modules"/"ignored").mkdir(parents=True)
    (tmp_path/".git").mkdir()
    (tmp_path/"frontend"/"package.json").write_text('{"dependencies":{"react":"19.0.0","next":"15.0.0"}}')
    (tmp_path/"frontend"/"server.ts").write_text("app.get('/health', () => {})\nrouter.post('/api/items', () => {})\n")
    (tmp_path/"backend"/"pyproject.toml").write_text('[project]\ndependencies = ["fastapi>=0.120"]\n')
    (tmp_path/"backend"/"api.py").write_text("@app.get('/api/v1/items')\ndef list_items():\n    return []\n")
    (tmp_path/"migrations"/"001.sql").write_text("SELECT 1;")
    (tmp_path/"tests"/"test_sample.py").write_text("def test_ok():\n    assert True\n")
    (tmp_path/"Dockerfile").write_text("FROM python:3.12-slim\n")
    (tmp_path/"README.md").write_text("# Fixture Repo\n")
    (tmp_path/"node_modules"/"ignored"/"package.json").write_text('{"dependencies":{"should-skip":"1.0.0"}}')
    (tmp_path/".git"/"config").write_text("[core]\n")
    result=scan(tmp_path)
    assert result["partial"] is False
    assert set(result["languages"])=={"Python","TypeScript"}
    frameworks={s["name"] for s in result["signals"] if s["type"]=="framework"}
    assert frameworks=={"react","next","fastapi"}
    routes={(s["method"],s["path"]) for s in result["signals"] if s["type"]=="route"}
    assert routes=={("GET","/health"),("POST","/api/items"),("GET","/api/v1/items")}
    signal_types={s["type"] for s in result["signals"]}
    assert {"frontend","backend","migrations","tests","documentation","Docker"}<=signal_types
    assert all("node_modules" not in f["file"] for f in result["findings"])
