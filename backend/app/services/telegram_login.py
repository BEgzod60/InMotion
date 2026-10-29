"""Server side of the Telegram bot deep-link sign-in.

See `app.models.telegram_login` for why this exists alongside the Login
Widget. The bot is the only component that ever decides who the user is;
the browser's half of the exchange proves only that it is the same browser
that started the request.
"""

import hashlib
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.time import as_aware
from app.models.telegram_login import (
    LOGIN_REQUEST_TTL_SECONDS,
    STATUS_APPROVED,
    STATUS_CONSUMED,
    STATUS_PENDING,
    TelegramLoginRequest,
    new_poll_token,
    new_start_token,
)
from app.models.user import User


def hash_poll_token(token: str) -> str:
    """Only the hash is stored, so a database leak cannot be replayed into
    a live session."""
    return hashlib.sha256(token.encode()).hexdigest()


async def create_request(db: AsyncSession, next_path: str) -> tuple[TelegramLoginRequest, str]:
    """Returns the row and the raw poll token (the only time it exists
    outside the browser that asked for it)."""
    await _purge_expired(db)

    poll_token = new_poll_token()
    row = TelegramLoginRequest(
        start_token=new_start_token(),
        poll_token_hash=hash_poll_token(poll_token),
        next_path=next_path,
        expires_at=datetime.now(timezone.utc) + timedelta(seconds=LOGIN_REQUEST_TTL_SECONDS),
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row, poll_token


async def approve(db: AsyncSession, start_token: str, user_id: str) -> bool:
    """Called by the bot once Telegram has authenticated the user."""
    row = (
        await db.execute(
            select(TelegramLoginRequest).where(TelegramLoginRequest.start_token == start_token)
        )
    ).scalar_one_or_none()

    if row is None or row.status != STATUS_PENDING:
        return False
    if as_aware(row.expires_at) < datetime.now(timezone.utc):
        return False

    row.status = STATUS_APPROVED
    row.user_id = user_id
    await db.commit()
    return True


async def claim(db: AsyncSession, poll_token: str) -> tuple[str, Optional[User], Optional[str]]:
    """Polled by the browser.

    Returns (status, user, next_path). The row is marked consumed the
    moment it hands a user back, so a second claim with the same token
    gets nothing.
    """
    row = (
        await db.execute(
            select(TelegramLoginRequest).where(
                TelegramLoginRequest.poll_token_hash == hash_poll_token(poll_token)
            )
        )
    ).scalar_one_or_none()

    if row is None:
        return "unknown", None, None

    if as_aware(row.expires_at) < datetime.now(timezone.utc):
        return "expired", None, None

    if row.status == STATUS_PENDING:
        return STATUS_PENDING, None, None

    if row.status == STATUS_CONSUMED:
        return "expired", None, None

    user = await db.get(User, row.user_id) if row.user_id else None
    if user is None:
        return "expired", None, None

    row.status = STATUS_CONSUMED
    await db.commit()
    return STATUS_APPROVED, user, row.next_path


async def _purge_expired(db: AsyncSession) -> None:
    """Keeps the table from accumulating abandoned requests. Cheap enough
    to run on creation; there is no separate scheduler for it."""
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=LOGIN_REQUEST_TTL_SECONDS * 2)
    await db.execute(
        delete(TelegramLoginRequest).where(TelegramLoginRequest.created_at < cutoff)
    )
    await db.commit()
