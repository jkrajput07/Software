"""Read static dependency manifests in a selected local Windows folder."""
import argparse
import ast
import re
from contextlib import ExitStack
from datetime import datetime,timezone
import json
import os
from pathlib import Path
import stat
import sys
from typing import get_args
import win32file
import win32con
import pywintypes

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from backend.repository import Manifest,inventory

IGNORE={".git",".svn",".hg",".venv","node_modules","dist","build","target","vendor",".runtime"}
NAMES=set(get_args(Manifest.model_fields["filename"].annotation))
LANGUAGES={".py":"Python",".js":"JavaScript",".jsx":"JavaScript",".ts":"TypeScript",".tsx":"TypeScript",
           ".java":"Java",".cs":"C#",".go":"Go",".rs":"Rust",".rb":"Ruby",".php":"PHP",".dart":"Dart"}
FRAMEWORKS={"react","vue","angular","@angular/core","fastapi","django","flask","express","next","nuxt","flutter",
            "laravel/framework","rails","spring-boot","microsoft.aspnetcore.app"}
VERBS={"get","post","put","patch","delete","head","options"}


def read_inside(root,path,limit):
    with ExitStack() as resources:
        handle=win32file.CreateFile(str(path),win32con.GENERIC_READ,win32con.FILE_SHARE_READ,None,
            win32con.OPEN_EXISTING,win32file.FILE_FLAG_OPEN_REPARSE_POINT,0)
        resources.callback(handle.Close)
        actual=Path(win32file.GetFinalPathNameByHandle(handle,0).removeprefix("\\\\?\\"))
        attributes=win32file.GetFileInformationByHandle(handle)[0]
        if attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT or not actual.is_relative_to(root):
            raise ValueError("File outside selected repository")
        size=win32file.GetFileSize(handle)
        if size>limit:
            raise ValueError("File exceeds scan limit")
        return win32file.ReadFile(handle,size)[1] if size else b""


def static_routes(source,suffix):
    if suffix==".py":
        routes=[]
        for node in ast.walk(ast.parse(source)):
            if isinstance(node,(ast.FunctionDef,ast.AsyncFunctionDef)):
                for expr in node.decorator_list:
                    if (isinstance(expr,ast.Call) and isinstance(expr.func,ast.Attribute) and expr.func.attr in VERBS
                        and expr.args and isinstance(expr.args[0],ast.Constant) and isinstance(expr.args[0].value,str)):
                        routes.append((expr.func.attr,expr.args[0].value))
    else:
        routes=re.findall(r"""\b(?:app|router)\.(get|post|put|patch|delete|head|options)\s*\(\s*["']([^"'\r\n]{1,160})["']""",source)
    return [{"method":verb.upper(),"path":path} for verb,path in routes if re.fullmatch(r"/[\w/{}:.-]{0,159}",path)][:250]


def scan(folder):
    root=Path(folder).resolve(strict=True)
    if not root.is_dir() or str(root).startswith("\\\\") or root==Path(root.anchor):
        raise ValueError("Select a local repository folder")
    findings=[]
    signals=[]
    languages=set()
    files=0
    bytes_read=0
    incomplete=False
    for base,dirs,names in os.walk(root,followlinks=False):
        safe_dirs=[]
        for name in dirs:
            child=Path(base)/name
            if name.startswith(".") or name in IGNORE:
                continue
            if not child.lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                safe_dirs.append(name)
        dirs[:]=sorted(safe_dirs)
        if len(Path(base).relative_to(root).parts)>=12:
            incomplete|=bool(dirs)
            dirs.clear()
        for filename in sorted(names):
            files+=1
            if files>20000 or bytes_read>16*1024*1024:
                return {"partial":True,"findings":findings,"signals":signals,"languages":sorted(languages)}
            canonical="project.csproj" if filename.endswith(".csproj") else filename
            path=Path(base)/filename
            relative=path.relative_to(root).as_posix()
            suffix=path.suffix.lower()
            if suffix in LANGUAGES:
                languages.add(LANGUAGES[suffix])
            if canonical not in NAMES:
                if len(signals)<2000:
                    parts=set(path.relative_to(root).parts[:-1])
                    markers=parts & {"frontend","backend","migrations","tests","docs"}
                    if filename.lower().startswith("readme."):
                        markers.add("documentation")
                    for mark in markers:
                        if not any(s["type"]==mark for s in signals):
                            signals.append({"type":mark,"source":relative,"confidence":"path convention"})
                if suffix not in {".py",".ts",".js",".tsx",".jsx"} or len(signals)>=2000:
                    continue
                try:
                    raw=read_inside(root,path,min(256000,16*1024*1024-bytes_read))
                    bytes_read+=len(raw)
                    for route in static_routes(raw.decode("utf-8-sig"),suffix):
                        signals.append({"type":"route","source":relative,"confidence":"static declaration",**route})
                except (ValueError,OSError,pywintypes.error,SyntaxError,RecursionError):
                    incomplete=True
                continue
            try:
                raw=read_inside(root,path,min(512000,16*1024*1024-bytes_read))
                bytes_read+=len(raw)
                dependencies=inventory(Manifest(filename=canonical,content=raw.decode("utf-8-sig")))
                for dep in dependencies:
                    if dep["name"].lower() in FRAMEWORKS:
                        signals.append({"type":"framework","source":relative,"confidence":dep["kind"],"name":dep["name"],"version":dep["version"]})
                if filename=="Dockerfile":
                    signals.append({"type":"Docker","source":relative,"confidence":"manifest present"})
                findings.append({"file":path.relative_to(root).as_posix(),"detected_at":datetime.now(timezone.utc).isoformat(),
                                 "confidence":"manifest declaration","dependencies":dependencies})
            except (ValueError,OSError,pywintypes.error,AttributeError,TypeError,RecursionError):
                incomplete=True
    return {"partial":incomplete,"findings":findings,"signals":signals,"languages":sorted(languages)}


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    print(json.dumps(scan(parser.parse_args().folder),indent=2))
