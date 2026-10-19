"""A 134-minute mock outlives a 15-minute access token, so the refresh flow
is load-bearing for the exam, not a convenience."""

import pytest

from app.core.security import REFRESH_COOKIE_NAME


@pytest.mark.asyncio
async def test_login_sets_refresh_cookie_and_refresh_returns_new_access_token(client):
    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "refresh-1"})
    assert login.status_code == 200
    assert REFRESH_COOKIE_NAME in login.cookies

    refreshed = await client.post("/api/v1/auth/refresh")
    assert refreshed.status_code == 200
    assert refreshed.json()["user"]["id"] == login.json()["user"]["id"]
    # The refresh token itself must rotate — that's the security-relevant
    # part. (The access token can be byte-identical when both are minted in
    # the same second, since `exp` has one-second granularity.)
    assert refreshed.cookies.get(REFRESH_COOKIE_NAME) != login.cookies.get(REFRESH_COOKIE_NAME)

    # the new access token actually authenticates
    me = await client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {refreshed.json()['access_token']}"},
    )
    assert me.status_code == 200


@pytest.mark.asyncio
async def test_rotated_refresh_token_cannot_be_reused(client):
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "refresh-2"})
    stale = client.cookies.get(REFRESH_COOKIE_NAME)

    first = await client.post("/api/v1/auth/refresh")
    assert first.status_code == 200

    # Replay the pre-rotation token: it must not be accepted.
    client.cookies.set(REFRESH_COOKIE_NAME, stale)
    replay = await client.post("/api/v1/auth/refresh")
    assert replay.status_code == 401


@pytest.mark.asyncio
async def test_refresh_without_cookie_is_rejected(client):
    client.cookies.clear()
    resp = await client.post("/api/v1/auth/refresh")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_logout_revokes_the_session(client):
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "refresh-3"})

    logout = await client.post("/api/v1/auth/logout")
    assert logout.status_code == 204

    after = await client.post("/api/v1/auth/refresh")
    assert after.status_code == 401


@pytest.mark.asyncio
async def test_expired_access_token_is_rejected_but_session_still_refreshes(client):
    """The exact situation a student hits 15 minutes into a module."""
    from app.core.security import create_access_token

    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "refresh-4"})
    user_id = login.json()["user"]["id"]

    expired = create_access_token(subject=user_id, expires_minutes=-1)
    rejected = await client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {expired}"})
    assert rejected.status_code == 401

    recovered = await client.post("/api/v1/auth/refresh")
    assert recovered.status_code == 200
    me = await client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {recovered.json()['access_token']}"},
    )
    assert me.status_code == 200
    assert me.json()["id"] == user_id
