from contextlib import asynccontextmanager
from pathlib import Path
import asyncio

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.exceptions import RequestValidationError
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .db import database
from .auth import router as auth_router
from .vault import router as vault_router, expire_leases
from .leases import leases
from .projects import router as projects_router
from .assets import router as assets_router
from .repository import router as repository_router
from .work import router as work_router
from .reports import router as reports_router
from .attachments import router as attachment_router
from .connection_test import router as probe_router


@asynccontextmanager
async def lifespan(app):
    engine = database()
    guard = engine.connect()
    try:
        if not guard.scalar(text("SELECT pg_try_advisory_lock_shared(826249306)")):
            raise RuntimeError("Database restore in progress.")
        guard.execute(text("""SELECT p.id,v.rotation_days,s.public_id,f.expires_at
            FROM devvault.project p,devvault.vault_entry v,devvault.auth_session s,devvault.factor_change f LIMIT 0"""))
        guard.commit()
    except SQLAlchemyError:
        guard.close()
        engine.dispose()
        raise RuntimeError("Startup failed. Check the runtime login and apply current migrations.") from None
    expiry = asyncio.create_task(expire_leases())
    try:
        yield
    finally:
        expiry.cancel()
        leases.clear()
        guard.close()
        engine.dispose()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(auth_router)
app.include_router(vault_router)
app.include_router(projects_router)
app.include_router(assets_router)
app.include_router(repository_router)
app.include_router(work_router)
app.include_router(reports_router)
app.include_router(attachment_router)
app.include_router(probe_router)


@app.exception_handler(RequestValidationError)
async def invalid_input(request, exc):
    return JSONResponse({"detail": "Invalid request fields"}, status_code=422)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])


@app.get("/api/v1/health")
def health():
    try:
        with database().connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(503, "Database unavailable") from None
    return {"status": "ready"}


@app.middleware("http")
async def security_headers(request: Request, call_next):
    origin = request.headers.get("origin")
    if origin and origin != str(request.base_url).rstrip("/"):
        return JSONResponse({"detail": "Origin rejected"}, status_code=403)
    response = await call_next(request)
    response.headers.update({
        "Content-Security-Policy": "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-store",
    })
    return response


dist = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if (dist / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")


@app.get("/", include_in_schema=False)
def homepage():
    if not (dist / "index.html").is_file():
        raise HTTPException(503, "Frontend build missing")
    return FileResponse(dist / "index.html")


@app.get("/favicon.svg", include_in_schema=False)
@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    icon = dist / "favicon.svg"
    if not icon.is_file():
        raise HTTPException(404)
    return FileResponse(icon, media_type="image/svg+xml")
