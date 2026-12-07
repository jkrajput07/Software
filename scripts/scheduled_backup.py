"""Configure an opt-in, current-user Windows Task Scheduler backup."""
import argparse
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from datetime import datetime,timezone
import win32crypt

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from scripts.backup import archive,read_archive


def config_path():
    identity=hashlib.sha256(str(ROOT).casefold().encode()).hexdigest()[:16]
    return identity,Path(os.environ["LOCALAPPDATA"])/"DevVault"/identity/"backup.dpapi"


def write_config(path,settings):
    path.parent.mkdir(parents=True,exist_ok=True)
    protected=win32crypt.CryptProtectData(json.dumps(settings).encode(),"DevVault backup configuration",None,None,None,1)
    temp=path.with_suffix(".tmp")
    temp.write_bytes(protected)
    temp.replace(path)


def run(path):
    settings=json.loads(win32crypt.CryptUnprotectData(path.read_bytes(),None,None,None,1)[1])
    directory=Path(settings["destination"]).resolve()
    output=archive(settings.get("database","devvault"),settings.get("port",5432),settings["password"],directory,settings["phrase"])
    manifest=read_archive(output,settings["phrase"])
    history_file=path.parent/"backup-history.json"
    history=json.loads(history_file.read_text(encoding="utf8")) if history_file.exists() else []
    history.append({"file":str(output),"created":manifest["created"],"verified":datetime.now(timezone.utc).isoformat()})
    retained=history[-settings["retain"]:]
    for old in history[:-settings["retain"]]:
        candidate=Path(old["file"])
        if candidate.parent.resolve()==directory and re.fullmatch(r"[a-f0-9]{32}\.dvb",candidate.name) and not candidate.is_symlink():
            candidate.unlink(missing_ok=True)
    temp=history_file.with_suffix(".tmp")
    temp.write_text(json.dumps(retained,indent=2),encoding="utf8")
    temp.replace(history_file)
    return output


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("action",choices=("configure","run","remove"))
    parser.add_argument("--time",default="19:00")
    parser.add_argument("--retain",type=int,choices=range(1,366),default=14,metavar="1..365")
    parser.add_argument("--destination",type=Path,default=Path.home()/"DevVault Backups")
    parser.add_argument("--database",choices=["devvault","devvault_test"],default="devvault")
    parser.add_argument("--port",type=int,default=5432)
    args=parser.parse_args()
    identity,path=config_path()
    name="DevVault Backup "+identity
    if args.action=="run":
        print(run(path))
    elif args.action=="remove":
        subprocess.run(["schtasks","/Delete","/TN",name,"/F"],check=True)
        path.unlink(missing_ok=True)
    else:
        if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d",args.time):
            raise SystemExit("Use a 24-hour HH:MM time.")
        if not 1<=args.port<=65535:
            raise SystemExit("Invalid local PostgreSQL port.")
        password=getpass.getpass("Migration login password: ")
        phrase=getpass.getpass("Separate backup passphrase (keep an offline copy): ")
        if len(phrase)<20 or phrase!=getpass.getpass("Confirm backup passphrase: "):
            raise SystemExit("Backup passphrase rejected.")
        write_config(path,dict(destination=str(args.destination.resolve()),password=password,phrase=phrase,
                               retain=args.retain,database=args.database,port=args.port))
        action=subprocess.list2cmdline([sys.executable,str(Path(__file__).resolve()),"run"])
        subprocess.run(["schtasks","/Create","/TN",name,"/TR",action,"/SC","DAILY","/ST",args.time,"/IT","/F"],check=True)


if __name__=="__main__":
    main()
