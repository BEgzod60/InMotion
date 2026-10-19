import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import JWTError, jwt

from app.core.config import get_settings

settings = get_settings()

REFRESH_COOKIE_NAME = "upscore_refresh"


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
