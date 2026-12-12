"""Cookie sessions, CSRF and the admin role gate."""

import pytest

from app.core.security import (
    ACCESS_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    CSRF_HEADER_NAME,
    REFRESH_COOKIE_NAME,
    create_access_token,
)
from app.services import rate_limit


@pytest.fixture(autouse=True)
def _reset_rate_limit():
    rate_limit.reset()
    yield
    rate_limit.reset()


async def _sign_in(client, telegram_id: str):
    client.cookies.clear()
    resp = await client.post("/api/v1/auth/dev-login", params={"telegram_id": telegram_id})
    assert resp.status_code == 200
    return resp


@pytest.mark.asyncio
async def test_sign_in_sets_httponly_session_cookies(client):
    resp = await _sign_in(client, "sess-1")

    cookie_headers = " ".join(resp.headers.get_list("set-cookie"))
    assert f"{ACCESS_COOKIE_NAME}=" in cookie_headers
    assert f"{REFRESH_COOKIE_NAME}=" in cookie_headers
    assert f"{CSRF_COOKIE_NAME}=" in cookie_headers

    # The two session cookies are HttpOnly; the CSRF one must not be, since
    # the SPA has to read it back.
    for line in resp.headers.get_list("set-cookie"):
        name = line.split("=", 1)[0]
        if name in (ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME):
            assert "httponly" in line.lower(), line
        if name == CSRF_COOKIE_NAME:
            assert "httponly" not in line.lower(), line
        assert "samesite=lax" in line.lower(), line


@pytest.mark.asyncio
async def test_cookie_session_authenticates_without_a_bearer_header(client):
    await _sign_in(client, "sess-2")
    me = await client.get("/api/v1/users/me")
    assert me.status_code == 200
    assert me.json()["role"] == "student"


@pytest.mark.asyncio
async def test_protected_endpoint_rejects_anonymous_request(client):
    client.cookies.clear()
    assert (await client.get("/api/v1/users/me")).status_code == 401
    assert (await client.get("/api/v1/me/stats")).status_code == 401
    assert (await client.get("/api/v1/attempts")).status_code == 401


@pytest.mark.asyncio
async def test_cookie_write_without_csrf_header_is_rejected(client):
    """A cross-site form POST would carry the cookie but never the header."""
    await _sign_in(client, "sess-csrf")

    forged = await client.post("/api/v1/users/me/link-telegram/token")
    assert forged.status_code == 403

    csrf = client.cookies.get(CSRF_COOKIE_NAME)
    allowed = await client.post(
        "/api/v1/users/me/link-telegram/token", headers={CSRF_HEADER_NAME: csrf}
    )
    assert allowed.status_code == 200


@pytest.mark.asyncio
async def test_mismatched_csrf_token_is_rejected(client):
    await _sign_in(client, "sess-csrf-2")
    resp = await client.post(
        "/api/v1/users/me/link-telegram/token", headers={CSRF_HEADER_NAME: "not-the-token"}
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_bearer_writes_do_not_need_csrf(client):
    """The exam client and the mini app authenticate by header, which a
    foreign page cannot set — so they are exempt."""
    login = await _sign_in(client, "sess-bearer")
    token = login.json()["access_token"]
    client.cookies.clear()

    resp = await client.post(
        "/api/v1/users/me/link-telegram/token", headers={"Authorization": f"Bearer {token}"}
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_expired_access_cookie_is_rejected():
    """A fresh client, so the only session cookie present is the expired one
    (httpx keeps several entries of the same name otherwise)."""
    from httpx import ASGITransport, AsyncClient

    from app.main import app

    expired = create_access_token(subject="whoever", expires_minutes=-1)
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
        cookies={ACCESS_COOKIE_NAME: expired},
    ) as fresh:
        assert (await fresh.get("/api/v1/users/me")).status_code == 401


@pytest.mark.asyncio
async def test_refresh_restores_the_session_and_logout_ends_it(client):
    await _sign_in(client, "sess-expiry")
    assert (await client.get("/api/v1/users/me")).status_code == 200

    assert (await client.post("/api/v1/auth/refresh")).status_code == 200
    assert (await client.get("/api/v1/users/me")).status_code == 200

    csrf = client.cookies.get(CSRF_COOKIE_NAME)
    out = await client.post("/api/v1/auth/logout", headers={CSRF_HEADER_NAME: csrf})
    assert out.status_code == 204

    # the revoked session cannot be refreshed back into life
    assert (await client.post("/api/v1/auth/refresh")).status_code == 401

    client.cookies.clear()
    assert (await client.get("/api/v1/users/me")).status_code == 401


@pytest.mark.asyncio
async def test_admin_endpoints_reject_a_student_session(client):
    """Signing in with any provider grants no privilege — the role does."""
    await _sign_in(client, "sess-student")

    for path in ("/api/v1/admin/users", "/api/v1/admin/categories", "/api/v1/admin/results"):
        assert (await client.get(path)).status_code == 403, path


@pytest.mark.asyncio
async def test_admin_role_is_required_from_the_database(client):
    await _sign_in(client, "sess-promote")
    me = (await client.get("/api/v1/users/me")).json()

    from app.core.database import AsyncSessionLocal
    from app.models.user import User

    async with AsyncSessionLocal() as db:
        user = await db.get(User, me["id"])
        user.role = "admin"
        await db.commit()

    assert (await client.get("/api/v1/admin/users")).status_code == 200


@pytest.mark.asyncio
async def test_telegram_login_is_rate_limited(client):
    client.cookies.clear()
    statuses = [
        (
            await client.post("/api/v1/auth/telegram", json={"init_data": "bogus"})
        ).status_code
        for _ in range(25)
    ]
    # Malformed input is a clean 401, never a 500 ...
    assert 500 not in statuses
    assert 401 in statuses
    # ... and repeated attempts eventually get throttled.
    assert 429 in statuses, "rate limiter did not engage"


@pytest.mark.asyncio
async def test_failed_refresh_clears_the_session_cookies(client):
    """The landing page trusts the readable csrf cookie as a "signed in" hint,
    so a session the server rejects must take that cookie with it."""
    client.cookies.clear()
    for cookies in ({"inmotion_refresh": "bogus", CSRF_COOKIE_NAME: "x"}, {CSRF_COOKIE_NAME: "x"}):
        client.cookies.clear()
        for name, value in cookies.items():
            client.cookies.set(name, value)
        resp = await client.post("/api/v1/auth/refresh")
        assert resp.status_code == 401
        cleared = " ".join(resp.headers.get_list("set-cookie")).lower()
        assert f"{CSRF_COOKIE_NAME}=\"\"" in cleared or f"{CSRF_COOKIE_NAME}=;" in cleared
