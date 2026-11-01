from datetime import datetime

import pytest

from app.core.database import AsyncSessionLocal
from app.models.test import Module, Question, Test


async def _seed_tiny_test() -> str:
    async with AsyncSessionLocal() as db:
        test = Test(name="Pytest mock", status="published", price_type="free")
        db.add(test)
        await db.flush()

        specs = [
            ("rw", 1, "base"),
            ("rw", 2, "easy"),
            ("rw", 2, "hard"),
            ("math", 1, "base"),
            ("math", 2, "easy"),
            ("math", 2, "hard"),
        ]
        for section, stage, difficulty in specs:
            module = Module(
                test_id=test.id,
                section=section,
                stage=stage,
                difficulty=difficulty,
                duration_seconds=120,
            )
            db.add(module)
            await db.flush()
            for i in range(1, 3):
                db.add(
                    Question(
                        module_id=module.id,
                        order=i,
                        type="mcq",
                        prompt=f"Q{i}",
                        options={"A": "a", "B": "b", "C": "c", "D": "d"},
                        answer="A",
                    )
                )
        await db.commit()
        return test.id


@pytest.mark.asyncio
async def test_full_attempt_flow(client):
    test_id = await _seed_tiny_test()

    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "pytest-1"})
    assert login.status_code == 200
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    tests_resp = await client.get("/api/v1/tests", headers=headers)
    assert any(t["id"] == test_id for t in tests_resp.json())

    start = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)
    assert start.status_code == 201
    state = start.json()
    attempt_id = state["attempt"]["id"]
    assert state["section"] == "rw"
    assert state["stage"] == 1

    # Walk RW module 1 -> RW module 2 -> break -> Math module 1 -> Math module 2.
    for _ in range(4):
        session_id = state["module_session"]["id"]
        for q in state["questions"]:
            answer = await client.put(
                f"/api/v1/module-sessions/{session_id}/answers",
                headers=headers,
                json={"question_id": q["id"], "value": "A"},
            )
            assert answer.status_code == 200

        submitted = await client.post(
            f"/api/v1/module-sessions/{session_id}/submit", headers=headers
        )
        assert submitted.status_code == 200
        body = submitted.json()
        assert body["correct_count"] == len(state["questions"])

        if body["awaiting_break"]:
            resumed = await client.post(
                f"/api/v1/attempts/{attempt_id}/start-next-module", headers=headers
            )
            assert resumed.status_code == 200
            state = resumed.json()
        elif body["attempt_status"] != "completed":
            current = await client.get(f"/api/v1/attempts/{attempt_id}/current", headers=headers)
            assert current.status_code == 200
            state = current.json()
        else:
            break

    result = await client.get(f"/api/v1/attempts/{attempt_id}/result", headers=headers)
    assert result.status_code == 200
    payload = result.json()
    assert payload["attempt"]["status"] == "completed"
    assert payload["total_score"] is not None
    assert 400 <= payload["total_score"] <= 1600

    # Result carries everything the review screen needs, per question.
    assert len(payload["questions"]) == 8  # 4 modules x 2 questions
    first = payload["questions"][0]
    assert first["correct"] is True
    assert first["student_answer"] == "A"
    assert first["correct_answer"] == "A"
    assert first["median_time_ms"]  # section norm fallback when no real median yet
    assert "pacing" in payload

    me = await client.get("/api/v1/users/me", headers=headers)
    assert me.json()["points"] >= 100  # mock_complete + module_complete bonuses


@pytest.mark.asyncio
async def test_concurrent_autosaves_keep_one_answer_row(client):
    """Regression: autosave writes on every interaction, so two writes for the
    same question could both insert and leave duplicate rows, after which
    every later save for that question failed with MultipleResultsFound."""
    import asyncio

    from sqlalchemy import func, select

    from app.models.attempt import Answer

    test_id = await _seed_tiny_test()
    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "pytest-race"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    state = (await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)).json()
    session_id = state["module_session"]["id"]
    question_id = state["questions"][0]["id"]

    # Fire several writes for the same question at once.
    responses = await asyncio.gather(
        *[
            client.put(
                f"/api/v1/module-sessions/{session_id}/answers",
                headers=headers,
                json={"question_id": question_id, "value": "A", "marked": i % 2 == 0},
            )
            for i in range(5)
        ]
    )
    assert all(r.status_code == 200 for r in responses), [r.status_code for r in responses]

    async with AsyncSessionLocal() as db:
        count = (
            await db.execute(
                select(func.count(Answer.id)).where(
                    Answer.module_session_id == session_id, Answer.question_id == question_id
                )
            )
        ).scalar_one()
    assert count == 1

    # And a follow-up save still works (it used to blow up at this point).
    after = await client.put(
        f"/api/v1/module-sessions/{session_id}/answers",
        headers=headers,
        json={"question_id": question_id, "value": "B"},
    )
    assert after.status_code == 200
    assert after.json()["value"] == "B"


@pytest.mark.asyncio
async def test_clearing_an_answer_persists(client):
    """Deselecting an option sends an explicit null — it must be saved, not
    treated as 'field omitted'."""
    test_id = await _seed_tiny_test()
    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "pytest-clear"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    state = (await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)).json()
    session_id = state["module_session"]["id"]
    question_id = state["questions"][0]["id"]

    await client.put(
        f"/api/v1/module-sessions/{session_id}/answers",
        headers=headers,
        json={"question_id": question_id, "value": "A"},
    )
    cleared = await client.put(
        f"/api/v1/module-sessions/{session_id}/answers",
        headers=headers,
        json={"question_id": question_id, "value": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["value"] is None


@pytest.mark.asyncio
async def test_datetimes_are_utc_aware(client):
    """Regression: SQLite returns naive datetimes, and a naive ISO string is
    parsed as *local* time in the browser — which shifted every deadline by
    the client's UTC offset and made the timer expire instantly."""
    test_id = await _seed_tiny_test()
    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "pytest-tz"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    start = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)
    body = start.json()

    def parse(value: str) -> datetime:
        # Python 3.9's fromisoformat predates "Z" support; browsers handle it.
        return datetime.fromisoformat(value.replace("Z", "+00:00"))

    for value in [
        body["module_session"]["deadline"],
        body["module_session"]["started_at"],
        body["attempt"]["started_at"],
        body["server_now"],
    ]:
        assert parse(value).tzinfo is not None, f"{value} has no timezone"

    # And the deadline must actually be in the future relative to server_now.
    assert parse(body["module_session"]["deadline"]) > parse(body["server_now"])


@pytest.mark.asyncio
async def test_server_time_and_attempt_listing(client):
    test_id = await _seed_tiny_test()

    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "pytest-2"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    time_resp = await client.get("/api/v1/time")
    assert time_resp.status_code == 200
    assert time_resp.json()["server_now"]

    empty = await client.get("/api/v1/attempts", headers=headers)
    assert empty.json() == []

    await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)

    listed = await client.get("/api/v1/attempts", headers=headers)
    assert listed.status_code == 200
    rows = listed.json()
    assert len(rows) == 1
    assert rows[0]["status"] == "in_progress"
    assert rows[0]["test_name"] == "Pytest mock"
    assert rows[0]["awaiting_break"] is False


@pytest.mark.asyncio
async def test_calculator_permission_is_decided_by_the_server(client):
    """RW modules ship calculator="none", Math modules "graphing" — the client
    only renders what the module payload says."""
    test_id = await _seed_tiny_test()
    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "pytest-calc"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    state = (await client.post(f"/api/v1/tests/{test_id}/attempts", headers=headers)).json()
    assert state["section"] == "rw"
    assert state["calculator"] == "none"

    seen = {state["section"]: state["calculator"]}
    for _ in range(3):
        attempt_id = state["attempt"]["id"]
        submitted = await client.post(
            f"/api/v1/module-sessions/{state['module_session']['id']}/submit", headers=headers
        )
        body = submitted.json()
        if body["attempt_status"] == "completed":
            break
        route = "start-next-module" if body["awaiting_break"] else "current"
        method = client.post if body["awaiting_break"] else client.get
        state = (await method(f"/api/v1/attempts/{attempt_id}/{route}", headers=headers)).json()
        seen[state["section"]] = state["calculator"]
    assert seen == {"rw": "none", "math": "graphing"}


@pytest.mark.asyncio
async def test_olympiad_leaderboard_ranks_best_attempt_per_student(client):
    from datetime import timedelta, timezone

    from app.models.attempt import Attempt
    from app.models.catalog import Category
    from app.models.user import User

    now = datetime.now(timezone.utc)
    async with AsyncSessionLocal() as db:
        cat = Category(slug="lb-sat", name="LB SAT", icon="Trophy", order=99)
        db.add(cat)
        await db.flush()
        test = Test(name="LB mock", status="published", price_type="free", category_id=cat.id)
        ali = User(name="Ali Valiyev")
        vali = User(name="Vali")
        db.add_all([test, ali, vali])
        await db.flush()

        def attempt(user, rw, math, minutes):
            return Attempt(
                user_id=user.id, test_id=test.id, status="completed",
                score_rw=rw, score_math=math,
                started_at=now - timedelta(minutes=minutes), finished_at=now,
            )

        db.add_all([
            attempt(ali, 300, 300, 90),   # Ali's weaker run
            attempt(ali, 400, 400, 80),   # Ali's best run -> 800
            attempt(vali, 400, 400, 60),  # same score, faster -> ranks first
        ])
        await db.commit()

    body = (await client.get("/api/v1/catalog/leaderboard", params={"category": "lb-sat"})).json()
    assert body["participants"] == 2
    assert [(e["rank"], e["name"], e["score"]) for e in body["entries"]] == [
        (1, "Vali", 800),
        (2, "Ali V.", 800),
    ]
    assert body["me"] is None

    empty = (await client.get("/api/v1/catalog/leaderboard", params={"category": "no-such"})).json()
    assert empty["participants"] == 0 and empty["entries"] == []
