import hashlib
import hmac
import secrets
import time
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr
import pyotp
import qrcode
from sqlalchemy import text
import win32crypt
import pywintypes

from .db import database
from .leases import leases

router = APIRouter(prefix="/api/v1/auth")
hasher = PasswordHasher()
cookie = "devvault_session"


def digest(value):
    return hashlib.sha256(value.encode()).digest()


def audit(conn, action):
    conn.execute(text("INSERT INTO devvault.auth_event(action) VALUES (:action)"), {"action": action})


def new_session(conn, response, verified):
    token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    conn.execute(text("INSERT INTO devvault.auth_session(digest,verified,csrf) VALUES (:d,:v,:c)"),
                 {"d": digest(token), "v": verified, "c": digest(csrf)})
    response.set_cookie(cookie, token, httponly=True, samesite="strict", path="/")
    return {"state": "authenticated" if verified else "mfa_pending", "csrf": csrf}


def session(conn, request, verified=True):
    key = digest(request.cookies.get(cookie, ""))
    row = conn.execute(text("""SELECT verified,csrf FROM devvault.auth_session WHERE digest=:d
        AND created_at > now()-interval '8 hours' AND touched > now()-
        (SELECT make_interval(mins=>idle_minutes) FROM devvault.preferences)
        AND (verified OR created_at > now()-interval '5 minutes') FOR UPDATE"""), {"d": key}).first()
    if not row or (verified and not row.verified):
        raise HTTPException(401, "Authentication required")
    if request.method != "GET" and not hmac.compare_digest(row.csrf, digest(request.headers.get("x-csrf-token",""))):
        raise HTTPException(403, "CSRF validation failed")
    conn.execute(text("UPDATE devvault.auth_session SET touched=now() WHERE digest=:d"), {"d": key})
    return row


def limit(conn, action):
    conn.execute(text("SELECT pg_advisory_xact_lock(826249303)"))
    count = conn.scalar(text("""SELECT count(*) FROM devvault.auth_event WHERE
        action=:a AND happened_at > now()-interval '5 minutes'"""), {"a": action})
    if count >= 8:
        raise HTTPException(429, "Try again later")


class Login(BaseModel):
    identifier: str = Field(min_length=1, max_length=320)
    password: SecretStr = Field(max_length=1024)


class Factor(BaseModel):
    code: SecretStr = Field(min_length=6, max_length=128)


class CurrentPassword(BaseModel):
    current: SecretStr = Field(min_length=1,max_length=1024)


class OwnerProfile(CurrentPassword):
    username:str=Field(min_length=1,max_length=120,pattern=r"^\S(?:[^\r\n]*\S)?$")
    email:str=Field(min_length=3,max_length=320,pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def recent_session(conn,request):
    session(conn,request)
    public_id=conn.scalar(text("""SELECT public_id FROM devvault.auth_session WHERE digest=:d
             AND created_at>now()-interval '5 minutes'"""),{"d":digest(request.cookies[cookie])})
    if not public_id:
        raise HTTPException(403,"Sign in again to change security settings")
    return public_id


def replace_codes(conn):
    codes=[secrets.token_urlsafe(24) for _ in range(8)]
    conn.execute(text("DELETE FROM devvault.recovery_code"))
    conn.execute(text("INSERT INTO devvault.recovery_code(digest) VALUES (:d)"),[{"d":digest(code)} for code in codes])
    return codes


@router.post("/factor-change")
def begin_factor_change(body:CurrentPassword,request:Request):
    with database().begin() as conn:
        limit(conn,"factor_change_failed")
        public_id=recent_session(conn,request)
        owner=conn.execute(text("SELECT username,password_hash FROM devvault.owner_account FOR UPDATE")).one()
        try:
            hasher.verify(owner.password_hash,body.current.get_secret_value())
        except VerifyMismatchError:
            audit(conn,"factor_change_failed")
        else:
            seed=pyotp.random_base32()
            protected=win32crypt.CryptProtectData(seed.encode(),"DevVault MFA",None,None,None,1)
            conn.execute(text("""INSERT INTO devvault.factor_change(session_id,factor,expires_at)
                VALUES(:id,:factor,now()+interval '5 minutes') ON CONFLICT(session_id) DO UPDATE SET
                factor=excluded.factor,expires_at=excluded.expires_at"""),{"id":public_id,"factor":protected})
            audit(conn,"factor_change_started")
            uri=pyotp.TOTP(seed).provisioning_uri(owner.username,issuer_name="DevVault")
            qr=qrcode.QRCode(border=4)
            qr.add_data(uri)
            return {"provisioning_uri":uri,"matrix":qr.get_matrix()}
    raise HTTPException(401,"Invalid credentials")


@router.post("/factor-change/confirm")
def finish_factor_change(body:Factor,request:Request,response:Response):
    with database().begin() as conn:
        limit(conn,"factor_change_failed")
        public_id=recent_session(conn,request)
        factor=conn.scalar(text("SELECT factor FROM devvault.factor_change WHERE session_id=:id AND expires_at>now() FOR UPDATE"),
                           {"id":public_id})
        step=int(time.time())//30
        valid=False
        if factor:
            seed=win32crypt.CryptUnprotectData(factor,None,None,None,1)[1].decode()
            valid=secrets.compare_digest(pyotp.TOTP(seed).at(step*30).encode(),body.code.get_secret_value().encode())
        if valid:
            conn.execute(text("UPDATE devvault.owner_account SET factor=:f,last_step=:s"),{"f":factor,"s":step})
            codes=replace_codes(conn)
            conn.execute(text("DELETE FROM devvault.auth_session"))
            leases.clear()
            audit(conn,"factor_changed")
            response.delete_cookie(cookie,path="/")
            return {"recovery_codes":codes,"state":"unauthenticated"}
        audit(conn,"factor_change_failed")
    raise HTTPException(401,"Invalid authentication code")


@router.post("/login")
def login(body: Login, request: Request, response: Response):
    if request.headers.get("x-devvault-request") != "1":
        raise HTTPException(403, "Application header required")
    with database().begin() as conn:
        limit(conn,"login_failed")
        row = conn.execute(text("SELECT username,email,password_hash FROM devvault.owner_account")).first()
        valid = False
        if row:
            try:
                valid = hasher.verify(row.password_hash, body.password.get_secret_value())
            except VerifyMismatchError:
                pass
        if valid and body.identifier.casefold() in (row.username.casefold(),row.email.casefold()):
            leases.pop(digest(request.cookies.get(cookie,"")),None)
            conn.execute(text("DELETE FROM devvault.auth_session WHERE digest=:d OR created_at < now()-interval '8 hours'"),
                         {"d": digest(request.cookies.get(cookie, ""))})
            audit(conn,"password_verified")
            return new_session(conn,response,False)
        audit(conn,"login_failed")
    raise HTTPException(401,"Invalid credentials")


@router.post("/verify")
def verify(body: Factor, request: Request, response: Response):
    with database().begin() as conn:
        limit(conn,"factor_failed")
        state = session(conn,request,False)
        if state.verified:
            raise HTTPException(409,"Already authenticated")
        row = conn.execute(text("SELECT factor,last_step FROM devvault.owner_account FOR UPDATE")).one()
        code = body.code.get_secret_value()
        step = int(time.time()) // 30
        valid = False
        if len(code) == 6 and code.isascii() and code.isdigit():
            try:
                seed=win32crypt.CryptUnprotectData(row.factor,None,None,None,1)[1].decode()
            except pywintypes.error:
                seed=None
            if seed:
                totp=pyotp.TOTP(seed)
                for candidate in (step,step-1):
                    if candidate > row.last_step and secrets.compare_digest(totp.at(candidate*30),code):
                        conn.execute(text("UPDATE devvault.owner_account SET last_step=:s"), {"s":candidate})
                        valid = True
                        break
        if not valid:
            valid = conn.execute(text("DELETE FROM devvault.recovery_code WHERE digest=:d"),
                                 {"d":digest(code)}).rowcount == 1
        if valid:
            conn.execute(text("DELETE FROM devvault.auth_session WHERE digest=:d"),
                         {"d":digest(request.cookies[cookie])})
            audit(conn,"mfa_verified")
            return new_session(conn,response,True)
        audit(conn,"factor_failed")
    raise HTTPException(401,"Invalid authentication code")


@router.get("/session")
def resume_session(request: Request):
    with database().begin() as conn:
        session(conn, request)
        if request.headers.get("x-devvault-request") != "1":
            raise HTTPException(403, "Application header required")
        csrf = secrets.token_urlsafe(32)
        conn.execute(text("UPDATE devvault.auth_session SET csrf=:c WHERE digest=:d"),
                     {"c": digest(csrf), "d": digest(request.cookies[cookie])})
        return {"state": "authenticated", "csrf": csrf}


@router.get("/me")
def me(request: Request):
    with database().begin() as conn:
        session(conn,request)
        return dict(conn.execute(text("SELECT username,email FROM devvault.owner_account")).mappings().one())


@router.put("/me")
def change_profile(body:OwnerProfile,request:Request):
    with database().begin() as conn:
        limit(conn,"profile_change_failed")
        recent_session(conn,request)
        stored=conn.scalar(text("SELECT password_hash FROM devvault.owner_account FOR UPDATE"))
        try:
            hasher.verify(stored,body.current.get_secret_value())
        except VerifyMismatchError:
            audit(conn,"profile_change_failed")
        else:
            conn.execute(text("UPDATE devvault.owner_account SET username=:u,email=:e"),{"u":body.username,"e":body.email})
            audit(conn,"owner_profile_updated")
            return {"username":body.username,"email":body.email}
    raise HTTPException(401,"Invalid credentials")


@router.get("/security")
def security(request:Request):
    with database().begin() as conn:
        session(conn,request)
        current=digest(request.cookies[cookie])
        rows=conn.execute(text("""SELECT public_id,verified,created_at,touched,digest=:current AS current
            FROM devvault.auth_session WHERE created_at>now()-interval '8 hours' AND touched>now()-
            (SELECT make_interval(mins=>idle_minutes) FROM devvault.preferences)
            AND (verified OR created_at>now()-interval '5 minutes') ORDER BY touched DESC"""),{"current":current})
        return {"mfa":True,"sessions":list(rows.mappings()),
                "remaining_recovery_codes":conn.scalar(text("SELECT count(*) FROM devvault.recovery_code")),
                "events":list(conn.execute(text("SELECT action,happened_at FROM devvault.auth_event ORDER BY happened_at DESC,id LIMIT 50")).mappings())}


@router.delete("/sessions/{public_id}")
def revoke(public_id:UUID,request:Request):
    with database().begin() as conn:
        session(conn,request)
        current=digest(request.cookies[cookie])
        if not conn.scalar(text("SELECT created_at>now()-interval '5 minutes' FROM devvault.auth_session WHERE digest=:d"),{"d":current}):
            raise HTTPException(403,"Sign in again to revoke a session")
        removed=conn.scalar(text("DELETE FROM devvault.auth_session WHERE public_id=:id AND digest<>:d RETURNING digest"),
                            {"id":public_id,"d":current})
        if removed is None:
            raise HTTPException(404,"Other session unavailable")
        leases.pop(removed,None)
        audit(conn,"session_revoked")
        return {"revoked":True}


class Preferences(BaseModel):
    idle_minutes:int=Field(ge=1,le=60)
    timezone:str=Field(max_length=80)
    currency:str=Field(pattern=r"^[A-Z]{3}$")
    date_format:Literal["YYYY-MM-DD","DD/MM/YYYY","MM/DD/YYYY"]
    notifications:bool


@router.get("/preferences")
def preferences(request:Request):
    with database().begin() as conn:
        session(conn,request)
        return dict(conn.execute(text("SELECT idle_minutes,timezone,currency,date_format,notifications FROM devvault.preferences")).mappings().one())


@router.put("/preferences")
def save_preferences(body:Preferences,request:Request):
    try:
        ZoneInfo(body.timezone)
    except (ValueError,ZoneInfoNotFoundError):
        raise HTTPException(422,"Unknown time zone") from None
    with database().begin() as conn:
        recent_session(conn,request)
        conn.execute(text("""UPDATE devvault.preferences SET idle_minutes=:idle_minutes,timezone=:timezone,
            currency=:currency,date_format=:date_format,notifications=:notifications"""),body.model_dump())
        leases.clear()
        audit(conn,"preferences_updated")
        return body


@router.post("/logout")
def logout(request: Request, response: Response):
    with database().begin() as conn:
        session(conn,request,False)
        conn.execute(text("DELETE FROM devvault.auth_session WHERE digest=:d"), {"d":digest(request.cookies[cookie])})
        audit(conn,"logout")
        leases.pop(digest(request.cookies[cookie]),None)
    response.delete_cookie(cookie,path="/")
    return {"state":"unauthenticated"}


class PasswordChange(BaseModel):
    current: SecretStr = Field(max_length=1024)
    replacement: SecretStr = Field(min_length=15, max_length=1024)


@router.post("/password")
def change_password(body: PasswordChange, request: Request, response: Response):
    with database().begin() as conn:
        limit(conn,"password_change_failed")
        session(conn,request)
        recent = conn.scalar(text("""SELECT created_at > now()-interval '5 minutes'
            FROM devvault.auth_session WHERE digest=:d"""), {"d":digest(request.cookies[cookie])})
        if not recent:
            raise HTTPException(403,"Sign in again to change the password")
        stored = conn.scalar(text("SELECT password_hash FROM devvault.owner_account FOR UPDATE"))
        try:
            hasher.verify(stored, body.current.get_secret_value())
        except VerifyMismatchError:
            audit(conn,"password_change_failed")
        else:
            conn.execute(text("UPDATE devvault.owner_account SET password_hash=:h"),
                         {"h":hasher.hash(body.replacement.get_secret_value())})
            conn.execute(text("DELETE FROM devvault.auth_session"))
            leases.clear()
            audit(conn,"password_changed")
            response.delete_cookie(cookie,path="/")
            return {"state":"unauthenticated"}
    raise HTTPException(401,"Invalid credentials")
