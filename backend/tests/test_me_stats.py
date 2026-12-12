"""/me/stats: the best score also says which test and direction it came from."""

import pytest

from app.core.database import AsyncSessionLocal
from app.models.attempt import Attempt
from app.models.catalog import Category
from app.models.test import Test


@pytest.mark.asyncio
async def test_best_score_names_its_test_and_category(client):
    client.cookies.clear()
    resp = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "stats-best"})
    assert resp.status_code == 200
    me = (await client.get("/api/v1/users/me")).json()

    async with AsyncSessionLocal() as db:
        cat = Category(slug="stats-sat", name="SAT")
        db.add(cat)
        await db.flush()
        weak = Test(name="Weak Mock", status="published", category_id=cat.id)
        strong = Test(name="Strong Mock", status="published", category_id=cat.id)
        db.add_all([weak, strong])
        await db.flush()
        db.add(Attempt(user_id=me["id"], test_id=weak.id, status="completed", score_rw=300, score_math=300))
        db.add(Attempt(user_id=me["id"], test_id=strong.id, status="completed", score_rw=700, score_math=650))
        await db.commit()

    stats = (await client.get("/api/v1/me/stats")).json()
    assert stats["best_score"] == 1350
    assert stats["best_score_test"] == "Strong Mock"
    assert stats["best_score_category"] == "SAT"
    assert stats["average_score"] == round((600 + 1350) / 2)


@pytest.mark.asyncio
async def test_best_score_fields_are_empty_without_results(client):
    client.cookies.clear()
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "stats-none"})
    stats = (await client.get("/api/v1/me/stats")).json()
    assert stats["best_score"] is None
    assert stats["best_score_test"] is None
    assert stats["best_score_category"] is None


@pytest.mark.asyncio
async def test_popular_sort_puts_the_most_taken_exam_first(client):
    client.cookies.clear()
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "pop-user"})
    me = (await client.get("/api/v1/users/me")).json()

    async with AsyncSessionLocal() as db:
        cat = Category(slug="pop-cat", name="Pop")
        db.add(cat)
        await db.flush()
        rare = Test(name="Rare Mock", status="published", category_id=cat.id)
        hit = Test(name="Hit Mock", status="published", category_id=cat.id)
        db.add_all([rare, hit])
        await db.flush()
        db.add(Attempt(user_id=me["id"], test_id=rare.id, status="in_progress"))
        for _ in range(3):
            db.add(Attempt(user_id=me["id"], test_id=hit.id, status="in_progress"))
        await db.commit()

    popular = (await client.get("/api/v1/catalog/exams", params={"category": "pop-cat", "sort": "popular"})).json()
    assert [e["name"] for e in popular] == ["Hit Mock", "Rare Mock"]
    assert popular[0]["attempts_count"] == 3

    assert (await client.get("/api/v1/catalog/exams", params={"sort": "bogus"})).status_code == 422


async def _published_test_with_module(name: str) -> str:
    from app.models.test import Module

    async with AsyncSessionLocal() as db:
        test = Test(name=name, status="published")
        db.add(test)
        await db.flush()
        db.add(Module(test_id=test.id, section="rw", stage=1, difficulty="base", duration_seconds=600))
        await db.commit()
        return test.id


@pytest.mark.asyncio
async def test_starting_a_running_test_again_resumes_it(client):
    test_id = await _published_test_with_module("Resume Mock")
    client.cookies.clear()
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "resume-user"})
    headers = {"x-csrf-token": client.cookies.get("inmotion_csrf") or ""}

    first = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)
    second = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)
    assert first.status_code == 201
    assert second.status_code == 200
    assert second.json()["attempt"]["id"] == first.json()["attempt"]["id"]

    attempts = (await client.get("/api/v1/attempts")).json()
    assert len([a for a in attempts if a["test_name"] == "Resume Mock"]) == 1


@pytest.mark.asyncio
async def test_an_expired_attempt_does_not_block_a_fresh_start(client):
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import update

    from app.models.attempt import ModuleSession

    test_id = await _published_test_with_module("Expired Mock")
    client.cookies.clear()
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "expired-user"})
    headers = {"x-csrf-token": client.cookies.get("inmotion_csrf") or ""}

    first = (await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)).json()
    async with AsyncSessionLocal() as db:
        await db.execute(
            update(ModuleSession)
            .where(ModuleSession.attempt_id == first["attempt"]["id"])
            .values(deadline=datetime.now(timezone.utc) - timedelta(minutes=5))
        )
        await db.commit()

    fresh = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)
    assert fresh.status_code == 201
    assert fresh.json()["attempt"]["id"] != first["attempt"]["id"]


@pytest.mark.asyncio
async def test_continue_lists_one_entry_per_test_with_the_most_progress_first(client):
    from datetime import datetime, timedelta, timezone

    from app.models.attempt import Answer, ModuleSession
    from app.models.test import Module, Question

    test_id = await _published_test_with_module("Dedupe Mock")
    client.cookies.clear()
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "dedupe-user"})
    me = (await client.get("/api/v1/users/me")).json()

    async with AsyncSessionLocal() as db:
        module = (await db.execute(select_module(test_id))).scalars().first()
        question = Question(module_id=module.id, order=1, type="mcq", prompt="2+2?", options={"A": "4"}, answer="A")
        db.add(question)
        now = datetime.now(timezone.utc)
        old = Attempt(user_id=me["id"], test_id=test_id, status="in_progress", started_at=now - timedelta(hours=2))
        newer = Attempt(user_id=me["id"], test_id=test_id, status="in_progress", started_at=now)
        db.add_all([old, newer])
        await db.flush()
        old_session = ModuleSession(attempt_id=old.id, module_id=module.id, deadline=now + timedelta(hours=1))
        new_session = ModuleSession(attempt_id=newer.id, module_id=module.id, deadline=now + timedelta(hours=1))
        db.add_all([old_session, new_session])
        await db.flush()
        db.add(Answer(module_session_id=old_session.id, question_id=question.id, value="A"))
        await db.commit()
        old_id = old.id

    items = (await client.get("/api/v1/me/continue")).json()["exams"]
    mine = [e for e in items if e["test_id"] == test_id]
    assert len(mine) == 1
    assert mine[0]["attempt_id"] == old_id  # the one with an answer, not the empty newer one
    assert mine[0]["answered"] == 1


def select_module(test_id: str):
    from sqlalchemy import select

    from app.models.test import Module

    return select(Module).where(Module.test_id == test_id)


@pytest.mark.asyncio
async def test_continue_omits_attempts_with_no_answers(client):
    test_id = await _published_test_with_module("Empty Mock")
    client.cookies.clear()
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "empty-user"})
    headers = {"x-csrf-token": client.cookies.get("inmotion_csrf") or ""}
    await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)

    items = (await client.get("/api/v1/me/continue")).json()["exams"]
    assert all(e["test_id"] != test_id for e in items)


@pytest.mark.asyncio
async def test_admin_can_open_a_students_result_but_other_students_cannot(client):
    test_id = await _published_test_with_module("Result Access Mock")
    client.cookies.clear()
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "result-owner"})
    me = (await client.get("/api/v1/users/me")).json()
    async with AsyncSessionLocal() as db:
        attempt = Attempt(user_id=me["id"], test_id=test_id, status="completed", score_rw=500, score_math=500)
        db.add(attempt)
        await db.commit()
        attempt_id = attempt.id
    assert (await client.get(f"/api/v1/attempts/{attempt_id}/result")).status_code == 200

    client.cookies.clear()
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "result-stranger"})
    assert (await client.get(f"/api/v1/attempts/{attempt_id}/result")).status_code == 404

    client.cookies.clear()
    await client.post("/api/v1/auth/dev-login", params={"telegram_id": "result-admin"})
    admin = (await client.get("/api/v1/users/me")).json()
    from app.models.user import User

    async with AsyncSessionLocal() as db:
        row = await db.get(User, admin["id"])
        row.role = "admin"
        await db.commit()
    assert (await client.get(f"/api/v1/attempts/{attempt_id}/result")).status_code == 200
