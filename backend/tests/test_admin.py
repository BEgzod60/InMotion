import pytest

from app.core.database import AsyncSessionLocal
from app.models.user import User


async def _make_admin(telegram_id: str, role: str, client) -> dict:
    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": telegram_id})
    token = login.json()["access_token"]
    user_id = login.json()["user"]["id"]

    async with AsyncSessionLocal() as db:
        user = await db.get(User, user_id)
        user.role = role
        await db.commit()

    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_student_is_rejected_from_admin(client):
    login = await client.post("/api/v1/auth/dev-login", params={"telegram_id": "plain-student"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    resp = await client.get("/api/v1/admin/dashboard", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_creates_publishes_and_tunes_thresholds(client):
    admin_headers = await _make_admin("admin-1", "admin", client)
    editor_headers = await _make_admin("editor-1", "content_editor", client)

    # content_editor can create content...
    create = await client.post(
        "/api/v1/admin/tests", headers=editor_headers, json={"name": "Admin-created mock"}
    )
    assert create.status_code == 201
    test_id = create.json()["id"]
    assert create.json()["status"] == "draft"

    module = await client.post(
        f"/api/v1/admin/tests/{test_id}/modules",
        headers=editor_headers,
        json={"section": "rw", "stage": 1, "difficulty": "base", "duration_seconds": 1920},
    )
    assert module.status_code == 201
    module_id = module.json()["id"]

    question = await client.post(
        f"/api/v1/admin/modules/{module_id}/questions",
        headers=editor_headers,
        json={
            "order": 1,
            "type": "mcq",
            "prompt": "2+2=?",
            "options": {"A": "3", "B": "4", "C": "5", "D": "6"},
            "answer": "B",
            "domain": "algebra",
            "difficulty": 1,
        },
    )
    assert question.status_code == 201

    # ...but cannot see/touch settings (admin-only).
    forbidden = await client.get("/api/v1/admin/settings", headers=editor_headers)
    assert forbidden.status_code == 403

    # draft -> published requires passing through review.
    bad_jump = await client.patch(
        f"/api/v1/admin/tests/{test_id}", headers=admin_headers, json={"status": "published"}
    )
    assert bad_jump.status_code == 409

    to_review = await client.patch(
        f"/api/v1/admin/tests/{test_id}", headers=admin_headers, json={"status": "review"}
    )
    assert to_review.status_code == 200

    published = await client.patch(
        f"/api/v1/admin/tests/{test_id}", headers=admin_headers, json={"status": "published"}
    )
    assert published.status_code == 200
    assert published.json()["status"] == "published"

    # published content is frozen — must duplicate to edit further.
    locked = await client.post(
        f"/api/v1/admin/modules/{module_id}/questions",
        headers=admin_headers,
        json={"order": 2, "type": "mcq", "prompt": "x", "options": {}, "answer": "A"},
    )
    assert locked.status_code == 409

    dup = await client.post(f"/api/v1/admin/tests/{test_id}/duplicate", headers=admin_headers)
    assert dup.status_code == 201
    assert dup.json()["status"] == "draft"

    # now visible to students via the public endpoint.
    public = await client.get("/api/v1/tests", headers=admin_headers)
    assert any(t["id"] == test_id for t in public.json())

    # admin tunes the adaptive threshold.
    tuned = await client.put(
        "/api/v1/admin/settings", headers=admin_headers, json={"values": {"rw_hard_threshold": 1}}
    )
    assert tuned.status_code == 200
    assert tuned.json()["values"]["rw_hard_threshold"] == 1

    audit = await client.get("/api/v1/admin/audit-log", headers=admin_headers)
    assert audit.status_code == 200
    actions = [row["action"] for row in audit.json()]
    assert "settings.update" in actions
    assert "test.update" in actions

    dashboard = await client.get("/api/v1/admin/dashboard", headers=admin_headers)
    assert dashboard.status_code == 200
    assert dashboard.json()["tests_published"] >= 1
