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
    return {"x-csrf-token": client.cookies.get("inmotion_csrf") or ""}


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


async def _make_test(name: str, status: str = "published") -> str:
    from app.models.test import Module, Question, Test

    async with AsyncSessionLocal() as db:
        test = Test(name=name, status=status)
        db.add(test)
        await db.flush()
        module = Module(test_id=test.id, section="rw", stage=1, difficulty="base", duration_seconds=600)
        db.add(module)
        await db.flush()
        db.add(Question(module_id=module.id, order=1, type="mcq", prompt="2+2?", options={"A": "4"}, answer="A"))
        await db.commit()
        return test.id


@pytest.mark.asyncio
async def test_a_published_test_can_be_archived_and_restored_but_not_edited(client):
    test_id = await _make_test("Archive Mock")
    await _sign_in(client, "arch-admin", admin=True)

    archived = await client.patch(f"/api/v1/admin/tests/{test_id}", json={"status": "archived"}, headers=_h(client))
    assert archived.status_code == 200
    assert archived.json()["status"] == "archived"

    # Archived tests are off the student site.
    client.cookies.clear()
    names = [e["name"] for e in (await client.get("/api/v1/catalog/exams", params={"limit": 100})).json()]
    assert "Archive Mock" not in names

    await _sign_in(client, "arch-admin", admin=True)
    blocked = await client.post(
        f"/api/v1/admin/tests/{test_id}/modules",
        json={"section": "math", "stage": 1, "difficulty": "base", "duration_seconds": 60},
        headers=_h(client),
    )
    assert blocked.status_code == 409

    restored = await client.patch(f"/api/v1/admin/tests/{test_id}", json={"status": "published"}, headers=_h(client))
    assert restored.json()["status"] == "published"

    # Draft -> archived is not a legal jump.
    draft_id = await _make_test("Draft Mock", status="draft")
    bad = await client.patch(f"/api/v1/admin/tests/{draft_id}", json={"status": "archived"}, headers=_h(client))
    assert bad.status_code == 409


@pytest.mark.asyncio
async def test_admin_test_list_carries_question_and_attempt_counts(client):
    test_id = await _make_test("Counted Mock")
    await _sign_in(client, "count-admin", admin=True)
    rows = (await client.get("/api/v1/admin/tests")).json()
    row = next(r for r in rows if r["id"] == test_id)
    assert row["question_count"] == 1
    assert row["attempts_count"] == 0

    dash = (await client.get("/api/v1/admin/dashboard")).json()
    assert {"tests_draft", "tests_review", "tests_published"} <= set(dash)


@pytest.mark.asyncio
async def test_question_bank_names_the_test_and_pages(client):
    await _make_test("Bank Mock")
    await _sign_in(client, "bank-admin", admin=True)
    page = (await client.get("/api/v1/admin/questions", params={"q": "2+2", "limit": 1})).json()
    assert len(page) == 1
    assert page[0]["test_name"]
    assert page[0]["test_id"]
    second = (await client.get("/api/v1/admin/questions", params={"q": "2+2", "limit": 1, "offset": 1})).json()
    assert second and second[0]["id"] != page[0]["id"]


@pytest.mark.asyncio
async def test_admin_review_list_shows_hidden_reviews_and_is_admin_only(client):
    await _sign_in(client, "rev-author")
    await client.put(
        "/api/v1/reviews/me",
        json={"rating": 4, "text": "Moderator ro'yxati uchun sharh."},
        headers=_h(client),
    )
    assert (await client.get("/api/v1/admin/reviews")).status_code == 403

    await _sign_in(client, "rev-mod", admin=True)
    rows = (await client.get("/api/v1/admin/reviews")).json()
    mine = next(r for r in rows if r["text"] == "Moderator ro'yxati uchun sharh.")
    assert mine["is_published"] is True
    hide = await client.patch(
        f"/api/v1/reviews/{mine['id']}/moderation", json={"is_published": False}, headers=_h(client)
    )
    assert hide.status_code == 200
    after = (await client.get("/api/v1/admin/reviews")).json()
    assert next(r for r in after if r["id"] == mine["id"])["is_published"] is False


@pytest.mark.asyncio
async def test_audit_log_names_the_actor_and_pages(client):
    await _sign_in(client, "audit-admin", admin=True)
    await client.post(
        "/api/v1/admin/plans",
        json={**BODY, "slug": "audit-plan", "name": "Audit"},
        headers=_h(client),
    )
    page = (await client.get("/api/v1/admin/audit-log", params={"limit": 1})).json()
    assert len(page) == 1
    assert page[0]["actor_name"]
    older = (await client.get("/api/v1/admin/audit-log", params={"limit": 1, "offset": 1})).json()
    assert older and older[0]["id"] != page[0]["id"]


@pytest.mark.asyncio
async def test_price_type_is_saved_for_tests_and_courses_and_validated(client):
    test_id = await _make_test("Price Mock", status="draft")
    await _sign_in(client, "price-admin", admin=True)

    saved = await client.patch(f"/api/v1/admin/tests/{test_id}", json={"price_type": "paid"}, headers=_h(client))
    assert saved.status_code == 200
    assert saved.json()["price_type"] == "paid"
    assert (await client.get(f"/api/v1/admin/tests/{test_id}")).json()["price_type"] == "paid"

    bad = await client.patch(f"/api/v1/admin/tests/{test_id}", json={"price_type": "gift"}, headers=_h(client))
    assert bad.status_code == 422

    course = await client.post(
        "/api/v1/admin/courses",
        json={"slug": "price-course", "title": "Price Course"},
        headers=_h(client),
    )
    assert course.status_code == 201
    course_id = course.json()["id"]
    assert course.json()["price_type"] == "free"

    edited = await client.patch(f"/api/v1/admin/courses/{course_id}", json={"price_type": "paid"}, headers=_h(client))
    assert edited.json()["price_type"] == "paid"
    rows = (await client.get("/api/v1/admin/courses")).json()
    row = next(r for r in rows if r["id"] == course_id)
    assert row["price_type"] == "paid"
    assert "language_id" in row

    assert (
        await client.patch(f"/api/v1/admin/courses/{course_id}", json={"price_type": "gift"}, headers=_h(client))
    ).status_code == 422
