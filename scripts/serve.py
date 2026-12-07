"""Own the foreground DevVault server and its cooperative shutdown signal."""
import asyncio
import getpass
import msvcrt
import os
from pathlib import Path
import secrets
import sys

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = Path(os.environ.get("DEVVAULT_PROCESS_DIR", ROOT / ".runtime"))
ACTIVE = RUNTIME / "active"
os.chdir(ROOT)
sys.path.insert(0, str(ROOT))


async def serve():
    import uvicorn
    if not (ROOT / "frontend/dist/index.html").is_file():
        raise SystemExit("Frontend build missing. Run setup.bat.")
    if not os.getenv("DEVVAULT_DB_PASSWORD") and not (ROOT / ".env").is_file():
        os.environ["DEVVAULT_DB_PASSWORD"] = getpass.getpass("devvault_app password: ")
    token = secrets.token_hex(24)
    signal = RUNTIME / ("stop-" + token)
    server = uvicorn.Server(uvicorn.Config("backend.main:app", host="127.0.0.1",
                            port=int(os.getenv("DEVVAULT_HTTP_PORT", "8765")), access_log=False, proxy_headers=False))
    async def watch():
        while not signal.exists():
            await asyncio.sleep(0.25)
        server.should_exit = True

    temporary = ACTIVE.with_suffix(".tmp")
    temporary.write_text(token, encoding="ascii")
    temporary.replace(ACTIVE)
    watcher = asyncio.create_task(watch())
    try:
        await server.serve()
        if not server.started:
            raise SystemExit("DevVault startup failed.")
    finally:
        watcher.cancel()
        ACTIVE.unlink(missing_ok=True)
        signal.unlink(missing_ok=True)


def main():
    import re
    import time
    RUNTIME.mkdir(exist_ok=True)
    if sys.argv[1:] == ["stop"]:
        if not ACTIVE.exists():
            print("DevVault is stopped.")
            return
        token = ACTIVE.read_text(encoding="ascii")
        if not re.fullmatch("[0-9a-f]{48}", token):
            raise SystemExit("Invalid DevVault process record.")
        (RUNTIME / ("stop-" + token)).touch()
        for _ in range(80):
            if not ACTIVE.exists() or ACTIVE.read_text(encoding="ascii") != token:
                print("DevVault stopped.")
                return
            time.sleep(.25)
        raise SystemExit("Shutdown could not be confirmed.")
    with (RUNTIME / "server.lock").open("a+b") as lock:
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            raise SystemExit("Another DevVault server is active.")
        asyncio.run(serve())

if __name__ == "__main__":
    main()
