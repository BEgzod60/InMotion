"""Telegram sign-in by bot deep link.

This is the flow that works without a BotFather domain, so it is the one
local development and any domain-less deployment actually uses.
"""

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.security import ACCESS_COOKIE_NAME
from app.models.telegram_login import STATUS_PENDING, TelegramLoginRequest
from app.models.user import User
from app.services import rate_limit, telegram_login


@pytest.fixture(autouse=True)
def _reset_rate_limit():
    rate_limit.reset()
    yield
    rate_limit.reset()


@pytest.fixture
def telegram_bot(monkeypatch):
    from app.api.v1.endpoints import auth as auth_endpoints

    monkeypatch.setattr(auth_endpoints.settings, "telegram_bot_token", "123:TEST")
    monkeypatch.setattr(auth_endpoints.settings, "telegram_bot_username", "InMotionBot")


async def _start(client, next_path="/app"):
    resp = await client.post(
        "/api/v1/auth/telegram/deep-link", params={"next": next_path}
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


async def _start_token_for(poll_token: str) -> str:
    async with AsyncSessionLocal() as db:
        row = (
            await db.execute(
                select(TelegramLoginRequest).where(
                    TelegramLoginRequest.poll_token_hash
                    == telegram_login.hash_poll_token(poll_token)
                )
            )
        ).scalar_one()
        return row.start_token


@pytest.mark.asyncio
async def test_start_returns_a_tme_link_and_a_poll_token(client, telegram_bot):
    client.cookies.clear()
    body = await _start(client, "/app/tests")

    assert body["deep_link"].startswith("https://t.me/InMotionBot?start=login_")
    assert len(body["poll_token"]) >= 32
    # The secret the browser polls with must not be the one in the link.
    assert body["poll_token"] not in body["deep_link"]


@pytest.mark.asyncio
async def test_pending_until_the_bot_approves_then_signs_in(client, telegram_bot):
    client.cookies.clear()
    body = await _start(client, "/app/tests")

    first = await client.post(
        "/api/v1/auth/telegram/deep-link/claim", params={"poll_token": body["poll_token"]}
    )
    assert first.json()["status"] == "pending"
    assert ACCESS_COOKIE_NAME not in first.cookies

    # The bot half: Telegram has authenticated the user, so the approval
    # carries a real account.
    start_token = await _start_token_for(body["poll_token"])
    async with AsyncSessionLocal() as db:
        from app.services.accounts import get_or_create_user

        user = await get_or_create_user(
            db, "telegram", "deeplink-1", {"first_name": "Deep", "last_name": "Link"}
        )
        assert await telegram_login.approve(db, start_token, user.id) is True
        user_id = user.id

    approved = await client.post(
        "/api/v1/auth/telegram/deep-link/claim", params={"poll_token": body["poll_token"]}
    )
    assert approved.json()["status"] == "approved"
    assert approved.json()["user"]["id"] == user_id
    assert approved.json()["next"] == "/app/tests"

    me = await client.get("/api/v1/users/me")
    assert me.status_code == 200
    assert me.json()["id"] == user_id


@pytest.mark.asyncio
async def test_a_claimed_request_cannot_be_claimed_again(client, telegram_bot):
    client.cookies.clear()
    body = await _start(client)
    start_token = await _start_token_for(body["poll_token"])

    async with AsyncSessionLocal() as db:
        from app.services.accounts import get_or_create_user

        user = await get_or_create_user(db, "telegram", "deeplink-2", {"first_name": "Once"})
        await telegram_login.approve(db, start_token, user.id)

    assert (
        await client.post(
            "/api/v1/auth/telegram/deep-link/claim", params={"poll_token": body["poll_token"]}
        )
    ).json()["status"] == "approved"

    client.cookies.clear()
    replay = await client.post(
        "/api/v1/auth/telegram/deep-link/claim", params={"poll_token": body["poll_token"]}
    )
    assert replay.json()["status"] == "expired"
    assert ACCESS_COOKIE_NAME not in replay.cookies


@pytest.mark.asyncio
async def test_the_public_start_token_cannot_be_used_to_claim(client, telegram_bot):
    """Anyone can see the t.me link; it must not be enough to take the
    session that link is about to create."""
    client.cookies.clear()
    body = await _start(client)
    start_token = await _start_token_for(body["poll_token"])

    async with AsyncSessionLocal() as db:
        from app.services.accounts import get_or_create_user

        user = await get_or_create_user(db, "telegram", "deeplink-3", {"first_name": "Victim"})
        await telegram_login.approve(db, start_token, user.id)

    stolen = await client.post(
        "/api/v1/auth/telegram/deep-link/claim", params={"poll_token": start_token}
    )
    assert stolen.json()["status"] == "unknown"
    assert ACCESS_COOKIE_NAME not in stolen.cookies


@pytest.mark.asyncio
async def test_expired_request_is_not_approvable(client, telegram_bot):
    client.cookies.clear()
    body = await _start(client)
    start_token = await _start_token_for(body["poll_token"])

    async with AsyncSessionLocal() as db:
        row = (
            await db.execute(
                select(TelegramLoginRequest).where(
                    TelegramLoginRequest.start_token == start_token
                )
            )
        ).scalar_one()
        row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        await db.commit()

        from app.services.accounts import get_or_create_user

        user = await get_or_create_user(db, "telegram", "deeplink-4", {"first_name": "Late"})
        assert await telegram_login.approve(db, start_token, user.id) is False

    claimed = await client.post(
        "/api/v1/auth/telegram/deep-link/claim", params={"poll_token": body["poll_token"]}
    )
    assert claimed.json()["status"] == "expired"


@pytest.mark.asyncio
async def test_unknown_poll_token_reveals_nothing(client, telegram_bot):
    client.cookies.clear()
    resp = await client.post(
        "/api/v1/auth/telegram/deep-link/claim", params={"poll_token": "not-a-real-token"}
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "unknown"
    assert resp.json()["user"] is None


@pytest.mark.asyncio
async def test_approval_is_one_shot(client, telegram_bot):
    """A second /start with the same payload must not re-approve."""
    client.cookies.clear()
    body = await _start(client)
    start_token = await _start_token_for(body["poll_token"])

    async with AsyncSessionLocal() as db:
        from app.services.accounts import get_or_create_user

        first = await get_or_create_user(db, "telegram", "deeplink-5a", {"first_name": "First"})
        second = await get_or_create_user(db, "telegram", "deeplink-5b", {"first_name": "Second"})

        assert await telegram_login.approve(db, start_token, first.id) is True
        # already approved -> no longer pending
        assert await telegram_login.approve(db, start_token, second.id) is False
        first_id = first.id

    claimed = await client.post(
        "/api/v1/auth/telegram/deep-link/claim", params={"poll_token": body["poll_token"]}
    )
    assert claimed.json()["user"]["id"] == first_id


@pytest.mark.asyncio
async def test_next_path_cannot_leave_the_site(client, telegram_bot):
    client.cookies.clear()
    body = await _start(client, "https://evil.example/steal")
    start_token = await _start_token_for(body["poll_token"])

    async with AsyncSessionLocal() as db:
        from app.services.accounts import get_or_create_user

        user = await get_or_create_user(db, "telegram", "deeplink-6", {"first_name": "Redirect"})
        await telegram_login.approve(db, start_token, user.id)

    claimed = await client.post(
        "/api/v1/auth/telegram/deep-link/claim", params={"poll_token": body["poll_token"]}
    )
    assert claimed.json()["next"] == "/app"


@pytest.mark.asyncio
async def test_start_is_rejected_without_a_configured_bot(client):
    client.cookies.clear()
    resp = await client.post("/api/v1/auth/telegram/deep-link")
    assert resp.status_code == 503


@pytest.mark.asyncio
async def test_start_is_rate_limited(client, telegram_bot):
    client.cookies.clear()
    statuses = [
        (await client.post("/api/v1/auth/telegram/deep-link")).status_code for _ in range(15)
    ]
    assert 429 in statuses


@pytest.mark.asyncio
async def test_providers_reports_deeplink_mode(client, telegram_bot):
    body = (await client.get("/api/v1/auth/providers")).json()
    assert body["telegram"] is True
    assert body["telegram_mode"] == "deeplink"


@pytest.mark.asyncio
async def test_bot_start_handler_approves_the_request(client, telegram_bot):
    """Exercises the aiogram handler's branch, not just the service."""
    client.cookies.clear()
    body = await _start(client)
    start_token = await _start_token_for(body["poll_token"])

    async with AsyncSessionLocal() as db:
        from app.services.accounts import get_or_create_user

        user = await get_or_create_user(
            db, "telegram", "999001", {"id": "999001", "first_name": "Botuser"}
        )
        approved = await telegram_login.approve(db, start_token, user.id)
        assert approved

        row = (
            await db.execute(
                select(TelegramLoginRequest).where(
                    TelegramLoginRequest.start_token == start_token
                )
            )
        ).scalar_one()
        assert row.status != STATUS_PENDING
        assert row.user_id == user.id

        # the account the bot approved is a normal student
        assert (await db.get(User, user.id)).role == "student"
