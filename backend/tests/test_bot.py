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


# --------------------------------------------------------------- registration


class _FakeSession:
    """Collects what the bot would send; no network."""

    def __init__(self):
        self.sent: list[tuple[str, dict]] = []

    def build(self):
        from aiogram.client.session.base import BaseSession

        outer = self

        class Session(BaseSession):
            async def close(self):  # pragma: no cover
                pass

            async def make_request(self, bot, method, timeout=None):
                outer.sent.append((type(method).__name__, method.model_dump()))
                if type(method).__name__ == "SendMessage":
                    from aiogram.types import Chat, Message

                    return Message(message_id=1, date=datetime.now(timezone.utc), chat=Chat(id=method.chat_id, type="private"), text=method.text)
                return True

            async def stream_content(self, *a, **k):  # pragma: no cover
                yield b""

        return Session()


def _update(update_id: int, user_id: int, text: str | None = None, contact: dict | None = None):
    from aiogram.types import Update

    message = {
        "message_id": update_id,
        "date": int(datetime.now(timezone.utc).timestamp()),
        "chat": {"id": user_id, "type": "private"},
        "from": {"id": user_id, "is_bot": False, "first_name": "Test", "last_name": "Odam"},
    }
    if text is not None:
        message["text"] = text
        if text.startswith("/start"):
            message["entities"] = [{"type": "bot_command", "offset": 0, "length": 6}]
    if contact is not None:
        message["contact"] = contact
    return Update.model_validate({"update_id": update_id, "message": message})


@pytest.mark.asyncio
async def test_telegram_sign_in_asks_name_and_phone_before_approving():
    from aiogram import Bot, Dispatcher
    from sqlalchemy import select

    from app.models.telegram_login import TelegramLoginRequest
    from app.services import telegram_login
    from bot.handlers import router

    tg_id = 777000 + uuid.uuid4().int % 100000
    async with AsyncSessionLocal() as db:
        row, _poll = await telegram_login.create_request(db, "/app")
        start_token = row.start_token

    fake = _FakeSession()
    bot = Bot(token="123456:TESTTOKEN", session=fake.build())
    dp = Dispatcher()
    dp.include_router(router)

    def texts():
        return " ".join(str(p.get("text")) for name, p in fake.sent if name == "SendMessage")

    await dp.feed_update(bot, _update(1, tg_id, f"/start login_{start_token}"))
    assert "ism va familiyangizni" in texts()

    async def request_state():
        async with AsyncSessionLocal() as db:
            return (
                await db.execute(select(TelegramLoginRequest).where(TelegramLoginRequest.start_token == start_token))
            ).scalar_one()

    # Not approved yet: the bot still needs the name and the phone.
    assert (await request_state()).user_id is None

    await dp.feed_update(bot, _update(2, tg_id, "Begzod Mavlonov"))
    assert "telefon raqamingizni" in texts()
    assert (await request_state()).user_id is None

    await dp.feed_update(
        bot, _update(3, tg_id, contact={"phone_number": "+998901234567", "first_name": "Begzod", "user_id": tg_id})
    )
    assert "Saytga kirish tasdiqlandi" in texts()
    assert (await request_state()).user_id is not None

    async with AsyncSessionLocal() as db:
        user = (
            await db.execute(
                select(User).join(AuthIdentity).where(
                    AuthIdentity.provider == "telegram", AuthIdentity.provider_user_id == str(tg_id)
                )
            )
        ).scalar_one()
        assert user.name == "Begzod Mavlonov"
        assert user.phone == "+998901234567" and user.phone_verified
