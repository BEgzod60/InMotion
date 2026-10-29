"""Subscription plans: public read, admin-only management."""

import pytest

from app.core.database import AsyncSessionLocal
from app.models.user import User


async def _sign_in(client, telegram_id: str, admin: bool = False):
    client.cookies.clear()
    resp = await client.post("/api/v1/auth/dev-login", params={"telegram_id": telegram_id})
    assert resp.status_code == 200
    me = (await client.get("/api/v1/users/me")).json()
    if admin:
        async with AsyncSessionLocal() as db:
            user = await db.get(User, me["id"])
            user.role = "admin"
            await db.commit()


def _h(client):
    return {"x-csrf-token": client.cookies.get("upscore_csrf") or ""}


BODY = {
    "slug": "pro-test",
    "name": "PRO",
    "price_per_day": 2500,
    "price_per_month": 75000,
    "features": ["  Javoblar tahlili ", "", "Ustoz bilan suhbat"],
    "cta_label": "Boshlash",
    "is_recommended": True,
}


@pytest.mark.asyncio
async def test_students_cannot_manage_plans(client):
    await _sign_in(client, "plan-student")
    assert (await client.get("/api/v1/admin/plans")).status_code == 403
    assert (await client.post("/api/v1/admin/plans", json=BODY, headers=_h(client))).status_code == 403


@pytest.mark.asyncio
async def test_admin_creates_edits_hides_and_deletes_a_plan(client):
    await _sign_in(client, "plan-admin", admin=True)

    created = await client.post("/api/v1/admin/plans", json=BODY, headers=_h(client))
    assert created.status_code == 201
    plan = created.json()
    # Blank lines are dropped and the rest are trimmed.
    assert plan["features"] == ["Javoblar tahlili", "Ustoz bilan suhbat"]

    dup = await client.post("/api/v1/admin/plans", json=BODY, headers=_h(client))
    assert dup.status_code == 409

    client.cookies.clear()
    public = (await client.get("/api/v1/plans")).json()
    assert any(p["slug"] == "pro-test" for p in public)

    await _sign_in(client, "plan-admin", admin=True)
    edited = await client.patch(
        f"/api/v1/admin/plans/{plan['id']}", json={"price_per_day": 3000}, headers=_h(client)
    )
    assert edited.json()["price_per_day"] == 3000

    await client.patch(
        f"/api/v1/admin/plans/{plan['id']}", json={"is_active": False}, headers=_h(client)
    )
    client.cookies.clear()
    assert all(p["slug"] != "pro-test" for p in (await client.get("/api/v1/plans")).json())

    await _sign_in(client, "plan-admin", admin=True)
    assert (await client.delete(f"/api/v1/admin/plans/{plan['id']}", headers=_h(client))).status_code == 204
    assert (await client.patch(f"/api/v1/admin/plans/{plan['id']}", json={}, headers=_h(client))).status_code == 404


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "patch",
    [
        {"slug": "Bad Slug"},
        {"price_per_day": -1},
        {"name": ""},
        {"features": ["x"] * 13},
        {"features": ["y" * 121]},
    ],
)
async def test_invalid_plans_are_rejected(client, patch):
    await _sign_in(client, "plan-admin2", admin=True)
    resp = await client.post(
        "/api/v1/admin/plans", json={**BODY, "slug": "invalid-x", **patch}, headers=_h(client)
    )
    assert resp.status_code == 422
