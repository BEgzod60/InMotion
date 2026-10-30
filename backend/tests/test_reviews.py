"""Public reviews: anyone reads, a signed-in student writes one."""

from typing import Optional

import pytest

from app.api.v1.endpoints.reviews import display_name
from app.core.database import AsyncSessionLocal
from app.models.user import User


async def _sign_in(client, telegram_id: str, name: Optional[str] = None):
    client.cookies.clear()
    resp = await client.post("/api/v1/auth/dev-login", params={"telegram_id": telegram_id})
    assert resp.status_code == 200
    me = (await client.get("/api/v1/users/me")).json()
    if name:
        async with AsyncSessionLocal() as db:
            user = await db.get(User, me["id"])
            user.name = name
            await db.commit()
    return me["id"]


def _headers(client):
    return {"x-csrf-token": client.cookies.get("upscore_csrf") or ""}


def test_display_name_shortens_the_last_name():
    assert display_name("Madina Karimova") == "Madina K."
    assert display_name("Jasur") == "Jasur"
    assert display_name("Ali Valiyev Karim") == "Ali K."
    assert display_name(None) == "UPscore o'quvchisi"
    assert display_name("  ") == "UPscore o'quvchisi"


@pytest.mark.asyncio
async def test_listing_is_public_and_hides_full_names(client):
    await _sign_in(client, "rev-a", "Madina Karimova")
    body = {"rating": 5, "text": "Juda yaxshi platforma, tavsiya qilaman!", "exam_label": "SAT"}
    assert (await client.put("/api/v1/reviews/me", json=body, headers=_headers(client))).status_code == 200

    client.cookies.clear()
    rows = (await client.get("/api/v1/reviews")).json()
    mine = [r for r in rows if r["text"] == body["text"]]
    assert len(mine) == 1
    assert mine[0]["name"] == "Madina K."
    assert "Karimova" not in str(mine[0])


@pytest.mark.asyncio
async def test_writing_requires_sign_in(client):
    client.cookies.clear()
    resp = await client.put("/api/v1/reviews/me", json={"rating": 5, "text": "x" * 20})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_one_review_per_user_second_save_edits(client):
    await _sign_in(client, "rev-b", "Jasur Rahmonov")
    first = {"rating": 3, "text": "Birinchi fikrim: yaxshi ekan."}
    second = {"rating": 5, "text": "Keyin fikrim o'zgardi: a'lo!"}
    r1 = (await client.put("/api/v1/reviews/me", json=first, headers=_headers(client))).json()
    r2 = (await client.put("/api/v1/reviews/me", json=second, headers=_headers(client))).json()
    assert r1["id"] == r2["id"]

    rows = (await client.get("/api/v1/reviews", params={"limit": 30})).json()
    assert sum(1 for r in rows if r["name"] == "Jasur R.") == 1
    assert (await client.get("/api/v1/reviews/me")).json()["rating"] == 5


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "body",
    [
        {"rating": 0, "text": "Yetarli uzunlikdagi matn."},
        {"rating": 6, "text": "Yetarli uzunlikdagi matn."},
        {"rating": 5, "text": "qisqa"},
        {"rating": 5, "text": "         "},
        {"rating": 5, "text": "x" * 601},
    ],
)
async def test_invalid_reviews_are_rejected(client, body):
    await _sign_in(client, "rev-c")
    resp = await client.put("/api/v1/reviews/me", json=body, headers=_headers(client))
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_admin_can_hide_a_review_and_students_cannot(client):
    await _sign_in(client, "rev-d", "Sevinch Abdullayeva")
    body = {"rating": 4, "text": "Moderatsiya sinovi uchun sharh."}
    review = (await client.put("/api/v1/reviews/me", json=body, headers=_headers(client))).json()

    resp = await client.patch(
        f"/api/v1/reviews/{review['id']}/moderation",
        json={"is_published": False},
        headers=_headers(client),
    )
    assert resp.status_code == 403

    async with AsyncSessionLocal() as db:
        user = (await db.get(User, (await client.get("/api/v1/users/me")).json()["id"]))
        user.role = "admin"
        await db.commit()

    resp = await client.patch(
        f"/api/v1/reviews/{review['id']}/moderation",
        json={"is_published": False},
        headers=_headers(client),
    )
    assert resp.status_code == 200

    client.cookies.clear()
    rows = (await client.get("/api/v1/reviews", params={"limit": 30})).json()
    assert all(r["id"] != review["id"] for r in rows)


@pytest.mark.asyncio
async def test_platform_stats_are_public_and_count_real_rows(client):
    client.cookies.clear()
    before = (await client.get("/api/v1/catalog/stats")).json()
    assert set(before) == {
        "active_students",
        "tests",
        "questions",
        "completed_attempts",
        "courses",
        "lessons",
        "satisfaction_percent",
    }

    await _sign_in(client, "stats-a", "Stat Student")
    await client.put(
        "/api/v1/reviews/me",
        json={"rating": 5, "text": "Statistika uchun sharh."},
        headers=_headers(client),
    )
    client.cookies.clear()
    after = (await client.get("/api/v1/catalog/stats")).json()
    assert after["active_students"] >= before["active_students"] + 1
    assert after["satisfaction_percent"] is not None


@pytest.mark.asyncio
async def test_category_detail_returns_subjects_languages_and_format(client):
    from app.core.database import AsyncSessionLocal
    from app.models.catalog import Category, ExamPart, Language

    async with AsyncSessionLocal() as db:
        parent = Category(slug="t-parent", name="Parent", order=1)
        db.add(parent)
        await db.flush()
        db.add(Category(slug="t-child", name="Child", parent_id=parent.id, order=1, show_in_nav=False))
        db.add(Language(code="tt", name="Test tili", category_id=parent.id, flag="🏳"))
        db.add(ExamPart(category_id=parent.id, kind="full", title="Full", order=1))
        db.add(ExamPart(category_id=parent.id, kind="section", title="Part A", duration_minutes=10, detail="5 savol", order=2))
        await db.commit()

    client.cookies.clear()
    body = (await client.get("/api/v1/catalog/categories/t-parent")).json()
    assert [c["slug"] for c in body["children"]] == ["t-child"]
    assert [lang["code"] for lang in body["languages"]] == ["tt"]
    assert [p["title"] for p in body["parts"]] == ["Full", "Part A"]

    child = (await client.get("/api/v1/catalog/categories/t-child")).json()
    assert child["parent_slug"] == "t-parent"

    assert (await client.get("/api/v1/catalog/categories/nope")).status_code == 404


@pytest.mark.asyncio
async def test_navigation_lists_exam_parts_under_their_category(client):
    from app.schemas.catalog import part_slug

    assert part_slug("Reading & Writing") == "reading-writing"
    assert part_slug("Full Mock Test") == "full-mock-test"

    client.cookies.clear()
    nav = (await client.get("/api/v1/catalog/navigation")).json()["items"]
    parent = next(i for i in nav if i["key"] == "cat:t-parent")
    parts = [c for c in parent["children"] if c["kind"] == "part"]
    assert [c["slug"] for c in parts] == ["t-parent/full", "t-parent/part-a"]

    detail = (await client.get("/api/v1/catalog/categories/t-parent")).json()
    assert [p["slug"] for p in detail["parts"]] == ["full", "part-a"]
