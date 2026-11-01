import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.core.database import AsyncSessionLocal
from app.models.link_token import LinkToken
from app.models.user import AuthIdentity, User
from bot.handlers import _consume_link_token


async def _make_google_user() -> str:
    unique = uuid.uuid4().hex[:8]
    async with AsyncSessionLocal() as db:
        user = User(name="Google User", email=f"g-{unique}@example.com")
        db.add(user)
        await db.flush()
        db.add(AuthIdentity(user_id=user.id, provider="google", provider_user_id=f"g-{unique}"))
        await db.commit()
        return user.id


@pytest.mark.asyncio
async def test_link_token_attaches_telegram_identity_once():
    user_id = await _make_google_user()

    async with AsyncSessionLocal() as db:
        token = LinkToken(
            token="testtoken123",
            user_id=user_id,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        )
        db.add(token)
        await db.commit()

    profile = {"id": 999111, "first_name": "Linked", "username": "linked_user"}

    async with AsyncSessionLocal() as db:
        ok = await _consume_link_token(db, "testtoken123", profile)
    assert ok is True

    # token is single-use
    async with AsyncSessionLocal() as db:
        again = await _consume_link_token(db, "testtoken123", profile)
    assert again is False

    async with AsyncSessionLocal() as db:
        from sqlalchemy import select

        result = await db.execute(
            select(AuthIdentity).where(
                AuthIdentity.provider == "telegram", AuthIdentity.provider_user_id == "999111"
            )
        )
        identity = result.scalar_one()
        assert identity.user_id == user_id


@pytest.mark.asyncio
async def test_expired_link_token_is_rejected():
    user_id = await _make_google_user()

    async with AsyncSessionLocal() as db:
        token = LinkToken(
            token="expiredtoken",
            user_id=user_id,
            expires_at=datetime.now(timezone.utc) - timedelta(minutes=1),
        )
        db.add(token)
        await db.commit()

    async with AsyncSessionLocal() as db:
        ok = await _consume_link_token(db, "expiredtoken", {"id": 222333, "first_name": "Late"})
    assert ok is False
