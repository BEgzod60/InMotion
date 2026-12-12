"""Passwordless sign-in: Google and Telegram.

Google's token endpoint and JWKS are mocked — what is under test here is
our own handling (state, PKCE, claim verification, account lookup), not
Google's availability.
"""

import hashlib
import hmac
import time
from typing import Optional

import pytest
from sqlalchemy import select

from app.core.security import ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME
from app.models.user import AuthIdentity, User
from app.services import google_auth, rate_limit
from app.services.telegram_auth import validate_widget_data

BOT_TOKEN = "123456:TEST-BOT-TOKEN"


def _widget_payload(user_id: str, *, auth_date: Optional[int] = None, **extra) -> dict:
    data = {
        "id": user_id,
        "first_name": "Telegram",
        "username": "tg_user",
        "auth_date": str(auth_date if auth_date is not None else int(time.time())),
        **extra,
    }
    check = "\n".join(f"{k}={data[k]}" for k in sorted(data))
    secret = hashlib.sha256(BOT_TOKEN.encode()).digest()
    data["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return data


@pytest.fixture(autouse=True)
def _reset_rate_limit():
    rate_limit.reset()
    yield
    rate_limit.reset()


@pytest.fixture
def telegram_bot(monkeypatch):
    from app.api.v1.endpoints import auth as auth_endpoints

    monkeypatch.setattr(auth_endpoints.settings, "telegram_bot_token", BOT_TOKEN)
    monkeypatch.setattr(auth_endpoints.settings, "telegram_bot_username", "InMotionBot")
    return BOT_TOKEN


# ------------------------------------------------------------------ telegram


def test_widget_signature_is_checked():
    payload = _widget_payload("555")
    assert validate_widget_data(payload, BOT_TOKEN)["id"] == "555"

    forged = _widget_payload("555")
    forged["hash"] = "0" * 64
    assert validate_widget_data(forged, BOT_TOKEN) is None

    # a field changed after signing must invalidate the payload
    tampered = _widget_payload("555")
    tampered["id"] = "999"
    assert validate_widget_data(tampered, BOT_TOKEN) is None


def test_widget_payload_expires():
    stale = _widget_payload("556", auth_date=int(time.time()) - 3600)
    assert validate_widget_data(stale, BOT_TOKEN) is None


@pytest.mark.asyncio
async def test_telegram_first_login_creates_user_then_reuses_it(client, telegram_bot):
    client.cookies.clear()

    first = await client.get(
        "/api/v1/auth/telegram/callback", params=_widget_payload("tg-new-1"), follow_redirects=False
    )
    assert first.status_code == 303
    assert "auth_error" not in first.headers["location"]
    assert ACCESS_COOKIE_NAME in first.cookies
    assert REFRESH_COOKIE_NAME in first.cookies

    me = await client.get("/api/v1/users/me")
    assert me.status_code == 200
    user_id = me.json()["id"]

    client.cookies.clear()
    second = await client.get(
        "/api/v1/auth/telegram/callback", params=_widget_payload("tg-new-1"), follow_redirects=False
    )
    assert second.status_code == 303

    again = await client.get("/api/v1/users/me")
    # Same identity -> same account, not a duplicate registration.
    assert again.json()["id"] == user_id


@pytest.mark.asyncio
async def test_telegram_forged_payload_is_rejected(client, telegram_bot):
    client.cookies.clear()
    forged = _widget_payload("tg-forged")
    forged["hash"] = "f" * 64

    resp = await client.get(
        "/api/v1/auth/telegram/callback", params=forged, follow_redirects=False
    )
    assert resp.status_code == 303
    assert "auth_error=telegram_failed" in resp.headers["location"]
    assert ACCESS_COOKIE_NAME not in resp.cookies


@pytest.mark.asyncio
async def test_telegram_callback_cannot_be_redirected_offsite(client, telegram_bot):
    client.cookies.clear()
    params = _widget_payload("tg-redirect")
    params["next"] = "https://evil.example/steal"

    resp = await client.get(
        "/api/v1/auth/telegram/callback", params=params, follow_redirects=False
    )
    assert resp.status_code == 303
    assert "evil.example" not in resp.headers["location"]


# -------------------------------------------------------------------- google


@pytest.fixture
def google_configured(monkeypatch):
    monkeypatch.setattr(google_auth.settings, "google_client_id", "test-client-id")
    monkeypatch.setattr(google_auth.settings, "google_client_secret", "test-secret")
    from app.api.v1.endpoints import auth as auth_endpoints

    monkeypatch.setattr(auth_endpoints.settings, "google_client_id", "test-client-id")
    monkeypatch.setattr(auth_endpoints.settings, "google_client_secret", "test-secret")


def test_pkce_challenge_matches_verifier():
    import base64
    import hashlib as _hashlib

    verifier, challenge = google_auth.make_pkce_pair()
    expected = (
        base64.urlsafe_b64encode(_hashlib.sha256(verifier.encode("ascii")).digest())
        .decode()
        .rstrip("=")
    )
    assert challenge == expected
    assert "=" not in challenge


@pytest.mark.asyncio
async def test_google_start_redirects_with_state_and_pkce(client, google_configured):
    client.cookies.clear()
    resp = await client.get(
        "/api/v1/auth/google/start", params={"next": "/app/tests"}, follow_redirects=False
    )
    assert resp.status_code == 307

    location = resp.headers["location"]
    assert location.startswith("https://accounts.google.com/o/oauth2/v2/auth")
    assert "code_challenge_method=S256" in location
    assert "client_id=test-client-id" in location
    assert "inmotion_oauth" in resp.cookies


@pytest.mark.asyncio
async def test_google_callback_rejects_mismatched_state(client, google_configured):
    client.cookies.clear()
    await client.get(
        "/api/v1/auth/google/start", params={"next": "/app"}, follow_redirects=False
    )

    resp = await client.get(
        "/api/v1/auth/google/callback",
        params={"code": "abc", "state": "not-the-state-we-issued"},
        follow_redirects=False,
    )
    assert resp.status_code == 303
    assert "auth_error=invalid_state" in resp.headers["location"]
    assert ACCESS_COOKIE_NAME not in resp.cookies


@pytest.mark.asyncio
async def test_google_callback_without_state_cookie_is_rejected(client, google_configured):
    client.cookies.clear()
    resp = await client.get(
        "/api/v1/auth/google/callback",
        params={"code": "abc", "state": "anything"},
        follow_redirects=False,
    )
    assert resp.status_code == 303
    assert "auth_error=invalid_state" in resp.headers["location"]


@pytest.mark.asyncio
async def test_google_first_login_creates_user_then_reuses_it(
    client, google_configured, monkeypatch
):
    """Drives the real callback with Google's two network calls stubbed."""
    claims = {
        "sub": "google-sub-1",
        "email": "student@example.com",
        "email_verified": True,
        "given_name": "Ali",
        "family_name": "Valiyev",
        "picture": "https://example.com/a.png",
        "locale": "uz-UZ",
    }

    async def fake_exchange(*, code, verifier, redirect_uri):
        assert code == "auth-code"
        assert verifier  # PKCE verifier round-tripped through the cookie
        return {"id_token": "stub-id-token"}

    async def fake_verify(id_token):
        assert id_token == "stub-id-token"
        return claims

    from app.api.v1.endpoints import auth as auth_endpoints

    monkeypatch.setattr(auth_endpoints.google_auth, "exchange_code", fake_exchange)
    monkeypatch.setattr(auth_endpoints.google_auth, "verify_id_token", fake_verify)

    async def sign_in() -> str:
        client.cookies.clear()
        start = await client.get(
            "/api/v1/auth/google/start", params={"next": "/app"}, follow_redirects=False
        )
        state = start.headers["location"].split("state=")[1].split("&")[0]
        callback = await client.get(
            "/api/v1/auth/google/callback",
            params={"code": "auth-code", "state": state},
            follow_redirects=False,
        )
        assert callback.status_code == 303, callback.headers.get("location")
        assert "auth_error" not in callback.headers["location"]
        me = await client.get("/api/v1/users/me")
        assert me.status_code == 200
        return me.json()["id"]

    first_id = await sign_in()
    second_id = await sign_in()
    assert first_id == second_id  # second visit signs in, not re-registers

    from app.core.database import AsyncSessionLocal

    async with AsyncSessionLocal() as db:
        identities = (
            await db.execute(
                select(AuthIdentity).where(AuthIdentity.provider == "google")
            )
        ).scalars().all()
        assert [i.provider_user_id for i in identities].count("google-sub-1") == 1

        user = await db.get(User, first_id)
        assert user.email == "student@example.com"
        assert user.role == "student"  # a provider never grants privilege


@pytest.mark.asyncio
async def test_google_and_telegram_accounts_are_not_merged_by_email(
    client, google_configured, telegram_bot, monkeypatch
):
    """Auto-merging on a matching address would let whoever controls that
    address take over an existing account."""
    client.cookies.clear()
    await client.get(
        "/api/v1/auth/telegram/callback",
        params=_widget_payload("tg-merge"),
        follow_redirects=False,
    )
    telegram_user_id = (await client.get("/api/v1/users/me")).json()["id"]

    from app.core.database import AsyncSessionLocal

    async with AsyncSessionLocal() as db:
        user = await db.get(User, telegram_user_id)
        user.email = "merge-check@example.com"
        await db.commit()

    async def fake_exchange(**_):
        return {"id_token": "stub"}

    async def fake_verify(_):
        return {
            "sub": "google-sub-merge",
            "email": "merge-check@example.com",
            "email_verified": True,
            "given_name": "Shared",
        }

    from app.api.v1.endpoints import auth as auth_endpoints

    monkeypatch.setattr(auth_endpoints.google_auth, "exchange_code", fake_exchange)
    monkeypatch.setattr(auth_endpoints.google_auth, "verify_id_token", fake_verify)

    client.cookies.clear()
    start = await client.get(
        "/api/v1/auth/google/start", params={"next": "/app"}, follow_redirects=False
    )
    state = start.headers["location"].split("state=")[1].split("&")[0]
    await client.get(
        "/api/v1/auth/google/callback",
        params={"code": "c", "state": state},
        follow_redirects=False,
    )

    google_user_id = (await client.get("/api/v1/users/me")).json()["id"]
    assert google_user_id != telegram_user_id


@pytest.mark.asyncio
async def test_providers_endpoint_reports_configuration(client, telegram_bot):
    resp = await client.get("/api/v1/auth/providers")
    assert resp.status_code == 200
    assert resp.json()["telegram"] is True
    assert resp.json()["telegram_bot"] == "InMotionBot"


@pytest.mark.asyncio
async def test_dev_tunnel_origin_is_used_for_oauth_redirects(client, monkeypatch):
    """Behind a dev tunnel the browser must be sent back to the tunnel's origin,
    not to localhost; outside dev the forwarded header is ignored."""
    from app.api.v1.endpoints import auth as auth_endpoint

    headers = {"x-forwarded-host": "demo.trycloudflare.com", "x-forwarded-proto": "https"}

    monkeypatch.setattr(auth_endpoint.settings, "environment", "dev")
    dev = await client.get("/api/v1/auth/google/start", headers=headers, follow_redirects=False)
    assert dev.headers["location"].startswith("https://demo.trycloudflare.com/?auth_error=")

    monkeypatch.setattr(auth_endpoint.settings, "environment", "production")
    prod = await client.get("/api/v1/auth/google/start", headers=headers, follow_redirects=False)
    assert "trycloudflare" not in prod.headers["location"]
