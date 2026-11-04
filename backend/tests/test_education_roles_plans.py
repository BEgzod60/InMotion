"""Center Admin / Group Manager roles and B2B plans (entitlements)."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.time import utcnow
from app.models.education import CenterPlan
from app.services.entitlements import effective_status
from tests.test_education import (
    API,
    _iso,
    create_center,
    join_student,
    make_test,
    make_user,
    rate_limit,
)


@pytest.fixture(autouse=True)
def _reset_limits():
    rate_limit.reset()


async def join_staff(client, cid, owner_h, role, name, group_id=None):
    uid, h = await make_user(name)
    inv = await client.post(
        f"{API}/education/centers/{cid}/invitations",
        json={"user_ids": [uid], "role": role, "group_id": group_id}, headers=owner_h,
    )
    assert inv.status_code == 201, inv.text
    acc = await client.post(f"{API}/education/invitations/{inv.json()['invitation_ids'][0]}/accept", headers=h)
    assert acc.status_code == 200, acc.text
    return uid, h


async def plan_id(slug):
    async with AsyncSessionLocal() as db:
        return (await db.execute(select(CenterPlan.id).where(CenterPlan.slug == slug))).scalar_one()


async def set_plan(client, admin_h, cid, slug, status="active", days=30, grace_days=0):
    r = await client.put(
        f"{API}/admin/education/centers/{cid}/subscription",
        json={"plan_slug": slug, "status": status, "current_period_end": (utcnow() + timedelta(days=days)).isoformat(), "grace_days": grace_days},
        headers=admin_h,
    )
    assert r.status_code == 200, r.text
    return r.json()


async def edit_plan(client, admin_h, slug, **fields):
    r = await client.patch(f"{API}/admin/education/plans/{await plan_id(slug)}", json=fields, headers=admin_h)
    assert r.status_code == 200, r.text


# ------------------------------------------------------------------- roles
@pytest.mark.asyncio
async def test_center_admin_manages_center_but_not_settings_or_owner(client):
    cid, owner_id, owner_h, _ = await create_center(client, "Roles A")
    admin_id, admin_h = await join_staff(client, cid, owner_h, "admin", "Center Admin")
    assert (await client.get(f"{API}/education/centers/{cid}", headers=admin_h)).json()["my_role"] == "admin"

    g = await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Admin group"}, headers=admin_h)
    assert g.status_code == 201, g.text
    await make_test(client, cid, admin_h)  # tests too
    uid, _ = await join_student(client, cid, admin_h, "By admin", group_id=g.json()["id"])  # invites students
    assert (await client.get(f"{API}/education/centers/{cid}/members?role=student", headers=admin_h)).json()["total"] >= 1
    assert (await client.get(f"{API}/education/centers/{cid}/billing", headers=admin_h)).status_code == 200

    # settings stay with the owner
    assert (await client.patch(f"{API}/education/centers/{cid}", json={"name": "Hacked"}, headers=admin_h)).status_code == 403
    # the owner cannot be removed, and an admin cannot invite another admin
    assert (await client.delete(f"{API}/education/centers/{cid}/members/{owner_id}", headers=admin_h)).status_code == 409
    other_id, _ = await make_user("Future admin")
    r = await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [other_id], "role": "admin"}, headers=admin_h)
    assert r.status_code == 403
    # an admin can remove a student, but only the owner can remove an admin
    assert (await client.delete(f"{API}/education/centers/{cid}/members/{uid}", headers=admin_h)).status_code == 204
    admin2_id, _ = await join_staff(client, cid, owner_h, "admin", "Second Admin")
    assert (await client.delete(f"{API}/education/centers/{cid}/members/{admin2_id}", headers=admin_h)).status_code == 403
    assert (await client.delete(f"{API}/education/centers/{cid}/members/{admin2_id}", headers=owner_h)).status_code == 204


@pytest.mark.asyncio
async def test_group_manager_is_limited_to_own_groups_and_cannot_create_content(client):
    cid, _, owner_h, _ = await create_center(client, "Roles B")
    mine = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Mine"}, headers=owner_h)).json()["id"]
    theirs = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Theirs"}, headers=owner_h)).json()["id"]
    _, gm_h = await join_staff(client, cid, owner_h, "group_manager", "Manager", group_id=mine)
    s_mine, _ = await join_student(client, cid, owner_h, "Mine S", group_id=mine)
    s_other, _ = await join_student(client, cid, owner_h, "Other S", group_id=theirs)
    ct = await make_test(client, cid, owner_h)

    groups = (await client.get(f"{API}/education/centers/{cid}/groups", headers=gm_h)).json()
    assert [g["name"] for g in groups] == ["Mine"]
    students = (await client.get(f"{API}/education/centers/{cid}/members?role=student", headers=gm_h)).json()["items"]
    assert [m["user_id"] for m in students] == [s_mine]
    assert (await client.get(f"{API}/education/centers/{cid}/groups/{theirs}/students", headers=gm_h)).status_code == 403
    assert (await client.post(f"{API}/education/centers/{cid}/announcements", json={"title": "Dars ko'chdi", "group_ids": [mine]}, headers=gm_h)).status_code == 201

    # no content creation, no group creation, no staff invitations, no settings
    body = {"title": "X", "duration_minutes": 10, "questions": [{"prompt": "1+1?", "options": {"A": "2", "B": "3"}, "answer": "A"}]}
    assert (await client.post(f"{API}/education/centers/{cid}/tests", json=body, headers=gm_h)).status_code == 403
    assert (await client.post(f"{API}/education/centers/{cid}/exams", json={"center_test_id": ct, "start_at": _iso(5), "end_at": _iso(60), "group_ids": [mine]}, headers=gm_h)).status_code == 403
    assert (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "New"}, headers=gm_h)).status_code == 403
    assert (await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "group", "target_ids": [mine]}, headers=gm_h)).status_code == 403
    uid, _ = await make_user("Late staff")
    assert (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid], "role": "teacher"}, headers=gm_h)).status_code == 403
    assert (await client.patch(f"{API}/education/centers/{cid}", json={"name": "No"}, headers=gm_h)).status_code == 403
    assert (await client.get(f"{API}/education/centers/{cid}/billing", headers=gm_h)).status_code == 403


@pytest.mark.asyncio
async def test_staff_roles_do_not_cross_centers(client):
    a, _, owner_a, _ = await create_center(client, "Tenant A")
    b, _, owner_b, _ = await create_center(client, "Tenant B")
    _, admin_a = await join_staff(client, a, owner_a, "admin", "Admin of A")
    for path in ("", "/groups", "/members", "/billing", "/dashboard"):
        assert (await client.get(f"{API}/education/centers/{b}{path}", headers=admin_a)).status_code == 404, path


# ------------------------------------------------------------------- plans
@pytest.mark.asyncio
async def test_center_without_subscription_stays_unlimited(client):
    cid, _, owner_h, _ = await create_center(client, "Legacy")
    b = (await client.get(f"{API}/education/centers/{cid}/billing", headers=owner_h)).json()
    assert b["status"] == "legacy" and b["writable"] and b["max_students"] is None and b["over_limit"] is False
    assert "live_exams" in b["features"] and "ai_import" in b["features"]
    await join_student(client, cid, owner_h, "Someone")
    ct = await make_test(client, cid, owner_h)
    r = await client.post(f"{API}/education/centers/{cid}/exams", json={"center_test_id": ct, "start_at": _iso(5), "end_at": _iso(60)}, headers=owner_h)
    assert r.status_code == 201, r.text


@pytest.mark.asyncio
async def test_plan_admin_endpoints_are_super_admin_only_and_validated(client):
    cid, _, owner_h, admin_h = await create_center(client, "Plan admin")
    assert (await client.get(f"{API}/admin/education/plans", headers=owner_h)).status_code == 403
    plans = (await client.get(f"{API}/admin/education/plans", headers=admin_h)).json()
    assert [p["slug"] for p in plans] == ["starter", "growth", "enterprise"]
    assert plans[0]["max_students"] == 50 and plans[2]["max_students"] is None
    r = await client.patch(f"{API}/admin/education/plans/{plans[0]['id']}", json={"features": ["teleport"]}, headers=admin_h)
    assert r.status_code == 422
    assert (await client.put(f"{API}/admin/education/centers/{cid}/subscription", json={"plan_slug": "starter", "status": "active"}, headers=owner_h)).status_code == 403
    assert (await client.put(f"{API}/admin/education/centers/{cid}/subscription", json={"plan_slug": "starter", "status": "active"}, headers=admin_h)).status_code == 422  # needs an end date
    assert (await client.put(f"{API}/admin/education/centers/{cid}/subscription", json={"plan_slug": "nope", "status": "trial"}, headers=admin_h)).status_code == 422
    centers = (await client.get(f"{API}/admin/education/centers", headers=admin_h)).json()
    assert next(c for c in centers if c["id"] == cid)["plan_slug"] is None
    await set_plan(client, admin_h, cid, "starter")
    centers = (await client.get(f"{API}/admin/education/centers", headers=admin_h)).json()
    mine = next(c for c in centers if c["id"] == cid)
    assert mine["plan_slug"] == "starter" and mine["subscription_status"] == "active"


@pytest.mark.asyncio
async def test_starter_plan_blocks_premium_features_and_growth_unlocks_them(client):
    cid, _, owner_h, admin_h = await create_center(client, "Starter Co")
    await set_plan(client, admin_h, cid, "starter")
    await join_student(client, cid, owner_h, "Someone")
    ct = await make_test(client, cid, owner_h)  # custom tests are in every plan
    exam = {"center_test_id": ct, "start_at": _iso(5), "end_at": _iso(60)}
    r = await client.post(f"{API}/education/centers/{cid}/exams", json=exam, headers=owner_h)
    assert r.status_code == 402, r.text
    assert (await client.post(f"{API}/education/centers/{cid}/tests/generate", json={"topic": "Algebra", "count": 3}, headers=owner_h)).status_code == 402
    assert (await client.get(f"{API}/education/centers/{cid}/results/export?format=xlsx", headers=owner_h)).status_code == 402
    assert (await client.get(f"{API}/education/centers/{cid}/analytics", headers=owner_h)).status_code == 200  # in Starter
    await set_plan(client, admin_h, cid, "growth")
    assert (await client.post(f"{API}/education/centers/{cid}/exams", json=exam, headers=owner_h)).status_code == 201


@pytest.mark.asyncio
async def test_seat_limits_are_enforced_for_students_and_staff(client):
    cid, _, owner_h, admin_h = await create_center(client, "Seats")
    await edit_plan(client, admin_h, "starter", max_students=2, max_staff=2)
    await set_plan(client, admin_h, cid, "starter")
    await join_student(client, cid, owner_h, "S1")
    await join_student(client, cid, owner_h, "S2")
    uid, h = await make_user("S3")
    inv = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid]}, headers=owner_h)).json()["invitation_ids"][0]
    full = await client.post(f"{API}/education/invitations/{inv}/accept", headers=h)
    assert full.status_code == 409 and "limit" in full.json()["detail"]
    b = (await client.get(f"{API}/education/centers/{cid}/billing", headers=owner_h)).json()
    assert b["students"] == 2 and b["max_students"] == 2 and b["staff"] == 1
    await join_staff(client, cid, owner_h, "teacher", "T1")  # staff seat 2/2
    uid2, h2 = await make_user("T2")
    inv2 = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid2], "role": "teacher"}, headers=owner_h)).json()["invitation_ids"][0]
    assert (await client.post(f"{API}/education/invitations/{inv2}/accept", headers=h2)).status_code == 409
    # the Super Admin's per-center cap still applies on top of the plan
    await edit_plan(client, admin_h, "starter", max_students=None, max_staff=None)
    await client.patch(f"{API}/admin/education/centers/{cid}", json={"max_students": 2}, headers=admin_h)
    assert (await client.post(f"{API}/education/invitations/{inv}/accept", headers=h)).status_code == 409


@pytest.mark.asyncio
async def test_lapsed_subscription_is_read_only_but_keeps_data_and_student_access(client):
    cid, _, owner_h, admin_h = await create_center(client, "Lapsed")
    await set_plan(client, admin_h, cid, "growth")
    g = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Group G"}, headers=owner_h)).json()["id"]
    sid, sh = await join_student(client, cid, owner_h, "Keeps access", group_id=g)
    ct = await make_test(client, cid, owner_h)
    assert (await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "group", "target_ids": [g]}, headers=owner_h)).status_code == 201

    await set_plan(client, admin_h, cid, "growth", status="expired", days=-1)
    b = (await client.get(f"{API}/education/centers/{cid}/billing", headers=owner_h)).json()
    assert b["status"] == "expired" and b["writable"] is False
    body = {"title": "New", "duration_minutes": 10, "questions": [{"prompt": "1+1?", "options": {"A": "2", "B": "3"}, "answer": "A"}]}
    assert (await client.post(f"{API}/education/centers/{cid}/tests", json=body, headers=owner_h)).status_code == 402
    uid, _ = await make_user("Blocked invite")
    assert (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid]}, headers=owner_h)).status_code == 402
    # nothing is deleted and reading still works
    assert (await client.get(f"{API}/education/centers/{cid}/tests", headers=owner_h)).json()["total"] == 1
    assert (await client.get(f"{API}/education/centers/{cid}/analytics", headers=owner_h)).status_code == 200
    assert (await client.get(f"{API}/education/centers/{cid}/members?role=student", headers=owner_h)).json()["total"] == 1
    # the student can still take the assigned test
    mine = (await client.get(f"{API}/education/centers/{cid}/my-tests", headers=sh)).json()
    assert len(mine) == 1
    assert (await client.post(f"{API}/education/tests/{ct}/start", headers=sh)).status_code == 200
    # renewing restores write access
    await set_plan(client, admin_h, cid, "growth")
    assert (await client.post(f"{API}/education/centers/{cid}/tests", json=body, headers=owner_h)).status_code == 201


def test_effective_status_follows_period_and_grace():
    from types import SimpleNamespace as NS

    now = utcnow()
    sub = lambda **kw: NS(status=kw.get("status", "active"), current_period_end=kw.get("end"), grace_until=kw.get("grace"))
    assert effective_status(sub(end=now + timedelta(days=1)), now) == "active"
    assert effective_status(sub(status="trial", end=now + timedelta(days=1)), now) == "trial"
    assert effective_status(sub(end=now - timedelta(hours=1), grace=now + timedelta(days=3)), now) == "past_due"
    assert effective_status(sub(end=now - timedelta(days=5), grace=now - timedelta(days=1)), now) == "expired"
    assert effective_status(sub(end=now - timedelta(hours=1)), now) == "expired"  # no grace configured
    assert effective_status(sub(status="expired", end=now + timedelta(days=9)), now) == "expired"
    assert effective_status(sub(status="past_due", grace=now + timedelta(days=1)), now) == "past_due"
    assert effective_status(sub(status="past_due", grace=now - timedelta(days=1)), now) == "expired"
