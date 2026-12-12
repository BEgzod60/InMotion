import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import JWTError, jwt

from app.core.config import get_settings

settings = get_settings()

REFRESH_COOKIE_NAME = "inmotion_refresh"
# The access token also rides in an HttpOnly cookie so the browser never
# has to keep it in JavaScript-reachable storage. The Bearer header is
# still accepted (the Telegram mini app and the API tests use it).
ACCESS_COOKIE_NAME = "inmotion_session"
# Readable by JS on purpose: the double-submit half of the CSRF defence.
CSRF_COOKIE_NAME = "inmotion_csrf"
CSRF_HEADER_NAME = "X-CSRF-Token"

ADMIN_2FA_COOKIE_NAME = "inmotion_admin_2fa"
ADMIN_2FA_EXPIRE_HOURS = 12


def create_access_token(subject: str, expires_minutes: Optional[int] = None) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=expires_minutes or settings.access_token_expire_minutes
    )
    payload = {"sub": subject, "exp": expire}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Optional[str]:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except JWTError:
        return None
    return payload.get("sub")


def generate_refresh_token() -> str:
    """Opaque, high-entropy token — not a JWT, so revoking it is just a row
    delete rather than a blocklist."""
    return secrets.token_urlsafe(48)


def hash_refresh_token(token: str) -> str:
    """Only the hash is stored, so a database leak doesn't hand out live
    sessions."""
    return hashlib.sha256(token.encode()).hexdigest()


def generate_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def create_admin_2fa_token(user_id: str, expires_hours: int = ADMIN_2FA_EXPIRE_HOURS) -> str:
    expire = datetime.now(timezone.utc) + timedelta(hours=expires_hours)
    payload = {"sub": user_id, "type": "admin_2fa", "exp": expire}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_admin_2fa_token(token: str) -> Optional[str]:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        if payload.get("type") != "admin_2fa":
            return None
        return payload.get("sub")
    except JWTError:
        return None
