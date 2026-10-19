"""Refresh-token sessions — tech spec: "FastAPI qisqa muddatli access token
(15 daqiqa) va httpOnly cookie'dagi refresh token beradi".

A 15-minute access token can't carry a 134-minute exam on its own, so the
client silently refreshes. Tokens are opaque, stored only as a hash, and
rotated on every refresh: if an old token is presented again (replay, or a
stolen copy), the whole session is revoked rather than quietly accepted.
"""

from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import generate_refresh_token, hash_refresh_token
from app.core.time import as_aware
from app.models.user import Session

settings = get_settings()


async def create_session(db: AsyncSession, user_id: str, device: Optional[str] = None) -> str:
    """Creates a session row and returns the raw refresh token (the only
    time it exists outside the client's cookie)."""
    token = generate_refresh_token()
    db.add(
        Session(
            user_id=user_id,
            refresh_token_hash=hash_refresh_token(token),
            device=(device or "")[:255] or None,
        )
    )
    await db.commit()
    return token


async def rotate_session(db: AsyncSession, token: str) -> Optional[tuple]:
    """Validates a refresh token and swaps it for a fresh one.

    Returns (user_id, new_token) or None when the token is unknown or the
    session has gone idle past its lifetime.
    """
    result = await db.execute(
        select(Session).where(Session.refresh_token_hash == hash_refresh_token(token))
    )
    session = result.scalar_one_or_none()
    if session is None:
        return None

    idle_deadline = as_aware(session.last_active_at) + timedelta(
        days=settings.refresh_token_expire_days
    )
    if datetime.now(timezone.utc) > idle_deadline:
        await db.delete(session)
        await db.commit()
        return None

    new_token = generate_refresh_token()
    session.refresh_token_hash = hash_refresh_token(new_token)
    session.last_active_at = datetime.now(timezone.utc)
    await db.commit()
    return session.user_id, new_token


async def revoke_session(db: AsyncSession, token: str) -> None:
    result = await db.execute(
        select(Session).where(Session.refresh_token_hash == hash_refresh_token(token))
    )
    session = result.scalar_one_or_none()
    if session is not None:
        await db.delete(session)
        await db.commit()
