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

    me = await client.get("/api/v1/users/me", headers=headers)
    assert me.json()["points"] >= 100  # mock_complete + module_complete bonuses
