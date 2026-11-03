"""One-click demo accounts: sign-in, a living demo center, hard limits."""

import pytest
from sqlalchemy import func, select

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal
from app.models.education import CenterAttempt, EducationCenter
from app.models.user import AuthIdentity
from app.services import rate_limit

API = "/api/v1"


@pytest.fixture(autouse=True)
def _on(monkeypatch):
    rate_limit.reset()
    monkeypatch.setattr(get_settings(), "demo_accounts_enabled", True)


async def login(client, role):
    client.cookies.clear()
    r = await client.post(f"{API}/auth/demo-login", json={"role": role})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]


@pytest.mark.asyncio
async def test_three_roles_sign_in_and_see_a_living_center(client):
    offered = (await client.get(f"{API}/auth/demo-accounts")).json()
    assert [a["role"] for a in offered] == ["student", "teacher", "owner"]

    owner_h, owner = await login(client, "owner")
    assert owner["role"] == "student"  # no platform privilege, ever
    centers = (await client.get(f"{API}/education/centers", headers=owner_h)).json()
    assert [(c["name"], c["my_role"]) for c in centers] == [("Demo Academy", "owner")]
    cid = centers[0]["id"]
    dash = (await client.get(f"{API}/education/centers/{cid}/dashboard", headers=owner_h)).json()
    assert dash["total_students"] == 7 and dash["active_groups"] == 1 and dash["total_tests"] == 1 and dash["completed_exams"] == 6
    results = (await client.get(f"{API}/education/centers/{cid}/results", headers=owner_h)).json()
    assert results["total"] == 6 and results["summary"]["average_percentage"] is not None

    teacher_h, _ = await login(client, "teacher")
    assert [c["my_role"] for c in (await client.get(f"{API}/education/centers", headers=teacher_h)).json()] == ["teacher"]
    assert (await client.get(f"{API}/education/centers/{cid}/results", headers=teacher_h)).json()["total"] == 6

    student_h, student = await login(client, "student")
    me = (await client.get(f"{API}/users/me", headers=student_h)).json()
    assert me["plan"] == "premium" and me["plan_expires_at"]
    tests = (await client.get(f"{API}/education/centers/{cid}/my-tests", headers=student_h)).json()
    assert len(tests) == 1 and tests[0]["question_count"] == 10
    run = (await client.post(f"{API}/education/tests/{tests[0]['id']}/start", headers=student_h)).json()
    done = (await client.post(f"{API}/education/attempts/{run['id']}/submit", headers=student_h)).json()
    assert done["status"] == "submitted"


@pytest.mark.asyncio
async def test_data_is_created_once(client):
    for role in ("owner", "teacher", "student", "owner", "student"):
        await login(client, role)
    async with AsyncSessionLocal() as db:
        assert (await db.execute(select(func.count(EducationCenter.id)).where(EducationCenter.name == "Demo Academy"))).scalar_one() == 1
        assert (await db.execute(select(func.count(AuthIdentity.id)).where(AuthIdentity.provider == "demo"))).scalar_one() == 3 + 6
        assert (await db.execute(select(func.count(CenterAttempt.id)))).scalar_one() >= 6


@pytest.mark.asyncio
async def test_demo_users_cannot_reach_real_people_or_money(client):
    owner_h, _ = await login(client, "owner")
    cid = (await client.get(f"{API}/education/centers", headers=owner_h)).json()[0]["id"]
    assert (await client.get(f"{API}/education/centers/{cid}/users/search", params={"q": "Aziza"}, headers=owner_h)).status_code == 403
    assert (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": ["x"]}, headers=owner_h)).status_code == 403
    assert (await client.post(f"{API}/education/centers/{cid}/invitations/link", json={}, headers=owner_h)).status_code == 403
    assert (await client.post(f"{API}/education/applications", json={"name": "Spam Center"}, headers=owner_h)).status_code == 403
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 40
    assert (await client.post(f"{API}/education/uploads/logo", files={"file": ("a.png", png, "image/png")}, headers=owner_h)).status_code == 403
    assert (await client.post(f"{API}/payments/checkout", json={"plan_slug": "premium", "provider": "click"}, headers=owner_h)).status_code == 403
    # and they are not admins
    assert (await client.get(f"{API}/admin/education/applications", headers=owner_h)).status_code == 403


@pytest.mark.asyncio
async def test_switched_off_means_404_and_empty_list(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "demo_accounts_enabled", False)
    assert (await client.get(f"{API}/auth/demo-accounts")).json() == []
    assert (await client.post(f"{API}/auth/demo-login", json={"role": "owner"})).status_code == 404
    monkeypatch.setattr(get_settings(), "demo_accounts_enabled", None)
    monkeypatch.setattr(get_settings(), "environment", "prod")  # off by default in production
    assert (await client.get(f"{API}/auth/demo-accounts")).json() == []
    assert (await client.post(f"{API}/auth/demo-login", json={"role": "bogus"})).status_code == 422
