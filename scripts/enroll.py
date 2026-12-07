"""Run locally once, from an interactive Windows terminal."""
import getpass
import os
from pathlib import Path
import secrets
import sys
import time
import pyotp
import qrcode
from sqlalchemy import text
import win32crypt

root = Path(__file__).resolve().parents[1]
os.chdir(root)
sys.path.insert(0,str(root))
from backend.auth import audit, digest, hasher
from backend.db import database


def main():
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        raise SystemExit("Enrollment requires a private interactive terminal.")
    if not os.getenv("DEVVAULT_DB_PASSWORD") and not (root / ".env").is_file():
        os.environ["DEVVAULT_DB_PASSWORD"] = getpass.getpass("Database runtime password: ")
    with database().begin() as conn:
        conn.execute(text("SELECT pg_advisory_xact_lock(826249304)"))
        if conn.scalar(text("SELECT EXISTS(SELECT FROM devvault.owner_account)")):
            raise SystemExit("Owner already enrolled.")
        username, email = input("Username: ").strip(), input("Email: ").strip()
        password = getpass.getpass("Choose login password (at least 15 characters): ")
        if not username or "@" not in email or len(password) < 15 or len(password)>1024 or password != getpass.getpass("Confirm: "):
            raise SystemExit("Invalid account details or password confirmation.")
        secret = pyotp.random_base32()
        qr = qrcode.QRCode()
        qr.add_data(pyotp.TOTP(secret).provisioning_uri(username, issuer_name="DevVault"))
        qr.print_ascii(invert=True)
        code = getpass.getpass("Scan QR and enter authenticator code: ")
        step = int(time.time()) // 30
        if not pyotp.TOTP(secret).verify(code,for_time=step*30):
            raise SystemExit("Enrollment code rejected.")
        factor = win32crypt.CryptProtectData(secret.encode(),"DevVault MFA",None,None,None,1)
        conn.execute(text("""INSERT INTO devvault.owner_account(username,email,password_hash,factor,last_step)
                     VALUES (:u,:e,:p,:f,:s)"""),dict(u=username,e=email,p=hasher.hash(password),f=factor,s=step))
        codes = [secrets.token_urlsafe(24) for _ in range(8)]
        conn.execute(text("INSERT INTO devvault.recovery_code(digest) VALUES (:d)"),[{"d":digest(c)} for c in codes])
        audit(conn,"owner_enrolled")
    print("Store these single-use recovery codes offline:")
    print("\n".join(codes))

if __name__ == "__main__":
    main()
