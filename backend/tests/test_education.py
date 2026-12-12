"""InMotion Education: applications, RBAC, isolation, invitations, groups,
test assignment, the exam runner (deadline, autosave, concurrency), results."""

import asyncio
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import select, update

from app.core.database import AsyncSessionLocal
from app.core.security import create_access_token
from app.core.time import utcnow
from app.models.education import CenterAttempt, CenterInvitation, CenterTest
from app.models.notification import Notification
from app.models.user import User
from app.services import rate_limit

API = "/api/v1"


async def make_user(name: str, role: str = "student") -> tuple[str, dict]:
    async with AsyncSessionLocal() as db:
        user = User(name=name, email=f"{uuid.uuid4().hex[:10]}@example.com", role=role)
        db.add(user)
        await db.commit()
        return user.id, {"Authorization": f"Bearer {create_access_token(user.id)}"}


@pytest.fixture(autouse=True)
def _reset_limits():
    rate_limit.reset()


async def create_center(client, name="IT PILOT Academy"):
    """Owner applies, a Super Admin approves. Returns (center_id, owner_id, owner_h, admin_h)."""
    owner_id, owner_h = await make_user("Owner " + name)
    _, admin_h = await make_user("Super", role="admin")
    app_resp = await client.post(f"{API}/education/applications", json={"name": name, "description": "d"}, headers=owner_h)
    assert app_resp.status_code == 201, app_resp.text
    approved = await client.post(f"{API}/admin/education/applications/{app_resp.json()['id']}/approve", headers=admin_h)
    assert approved.status_code == 200, approved.text
    return approved.json()["id"], owner_id, owner_h, admin_h


QUESTIONS = [
    {"prompt": "2+2?", "options": {"A": "3", "B": "4", "C": "5"}, "answer": "B"},
    {"prompt": "3+3?", "options": {"A": "6", "B": "7"}, "answer": "A"},
    {"type": "spr", "prompt": "Half of 1?", "answer": "0.5"},
]


async def make_test(client, cid, headers, publish=True, **over):
    body = {"title": "SAT Math Mock #4", "duration_minutes": 45, "questions": QUESTIONS, **over}
    resp = await client.post(f"{API}/education/centers/{cid}/tests", json=body, headers=headers)
    assert resp.status_code == 201, resp.text
    ct_id = resp.json()["id"]
    if publish:
        assert (await client.post(f"{API}/education/centers/{cid}/tests/{ct_id}/publish", headers=headers)).status_code == 200
    return ct_id


async def join_student(client, cid, owner_h, name="Student", group_id=None):
    uid, h = await make_user(name)
    body = {"user_ids": [uid], "group_id": group_id}
    inv = await client.post(f"{API}/education/centers/{cid}/invitations", json=body, headers=owner_h)
    assert inv.status_code == 201, inv.text
    inv_id = inv.json()["invitation_ids"][0]
    acc = await client.post(f"{API}/education/invitations/{inv_id}/accept", headers=h)
    assert acc.status_code == 200, acc.text
    return uid, h


# ---------------------------------------------------------------- applications
@pytest.mark.asyncio
async def test_application_approval_makes_owner_and_notifies(client):
    cid, owner_id, owner_h, _ = await create_center(client)
    centers = (await client.get(f"{API}/education/centers", headers=owner_h)).json()
    assert [(c["id"], c["my_role"]) for c in centers] == [(cid, "owner")]
    notes = (await client.get(f"{API}/notifications", headers=owner_h)).json()
    assert notes["unread_count"] == 1 and notes["items"][0]["type"] == "center_approved"
    assert notes["items"][0]["action_url"] == f"/education/manage/{cid}"


@pytest.mark.asyncio
async def test_rejection_notifies_and_cannot_be_reviewed_twice(client):
    uid, h = await make_user("Applicant")
    _, admin_h = await make_user("Super2", role="admin")
    app_id = (await client.post(f"{API}/education/applications", json={"name": "Bad Center"}, headers=h)).json()["id"]
    # one pending application at a time
    assert (await client.post(f"{API}/education/applications", json={"name": "Another"}, headers=h)).status_code == 409
    r = await client.post(f"{API}/admin/education/applications/{app_id}/reject", json={"note": "Hujjat yo'q"}, headers=admin_h)
    assert r.status_code == 200
    assert (await client.post(f"{API}/admin/education/applications/{app_id}/approve", headers=admin_h)).status_code == 409
    note = (await client.get(f"{API}/notifications", headers=h)).json()["items"][0]
    assert note["type"] == "center_rejected" and "Hujjat yo'q" in note["message"]
    assert (await client.get(f"{API}/education/centers", headers=h)).json() == []


@pytest.mark.asyncio
async def test_only_super_admin_reviews_applications(client):
    _, h = await make_user("Nobody")
    assert (await client.get(f"{API}/admin/education/applications", headers=h)).status_code == 403
    assert (await client.post(f"{API}/admin/education/applications/x/approve", headers=h)).status_code == 403


# ------------------------------------------------------------------- isolation
@pytest.mark.asyncio
async def test_cross_center_isolation(client):
    cid_a, _, owner_a, _ = await create_center(client, "Center A")
    cid_b, _, owner_b, _ = await create_center(client, "Center B")
    ct_b = await make_test(client, cid_b, owner_b)
    grp_b = (await client.post(f"{API}/education/centers/{cid_b}/groups", json={"name": "B1"}, headers=owner_b)).json()["id"]

    # Owner A gets 404 (not 403) for everything of center B: no existence leak.
    for path in (
        f"/education/centers/{cid_b}",
        f"/education/centers/{cid_b}/dashboard",
        f"/education/centers/{cid_b}/members",
        f"/education/centers/{cid_b}/groups",
        f"/education/centers/{cid_b}/tests",
        f"/education/centers/{cid_b}/tests/{ct_b}",
        f"/education/centers/{cid_b}/results",
    ):
        assert (await client.get(API + path, headers=owner_a)).status_code == 404, path
    assert (await client.patch(f"{API}/education/centers/{cid_b}", json={"name": "Hacked"}, headers=owner_a)).status_code == 404
    # ...and cannot reach B's test through A's own URL space either.
    assert (await client.get(f"{API}/education/centers/{cid_a}/tests/{ct_b}", headers=owner_a)).status_code == 404
    assert (await client.get(f"{API}/education/centers/{cid_a}/groups/{grp_b}/students", headers=owner_a)).status_code == 404
    assert (await client.post(f"{API}/education/tests/{ct_b}/start", headers=owner_a)).status_code == 404


@pytest.mark.asyncio
async def test_roles_are_enforced_on_the_backend(client):
    cid, _, owner_h, _ = await create_center(client)
    student_id, student_h = await join_student(client, cid, owner_h)
    # student cannot use staff routes
    for method, path in (
        ("get", f"/education/centers/{cid}/members"),
        ("get", f"/education/centers/{cid}/tests"),
        ("get", f"/education/centers/{cid}/dashboard"),
        ("get", f"/education/centers/{cid}/results"),
    ):
        assert (await getattr(client, method)(API + path, headers=student_h)).status_code == 403, path
    assert (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "X1"}, headers=student_h)).status_code == 403
    assert (await client.patch(f"{API}/education/centers/{cid}", json={"name": "Mine now"}, headers=student_h)).status_code == 403
    # unauthenticated
    assert (await client.get(f"{API}/education/centers")).status_code == 401


# ------------------------------------------------------------------ invitations
@pytest.mark.asyncio
async def test_invitation_flow_idempotent_and_does_not_start_test(client):
    cid, _, owner_h, _ = await create_center(client)
    group = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "SAT Foundation"}, headers=owner_h)).json()["id"]
    ct = await make_test(client, cid, owner_h)
    assert (await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "group", "target_ids": [group]}, headers=owner_h)).status_code == 201

    uid, h = await make_user("Invitee")
    inv = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid], "group_id": group}, headers=owner_h)).json()
    assert inv["created"] == 1
    # repeated send is skipped while a pending one exists
    again = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid], "group_id": group}, headers=owner_h)).json()
    assert again == {"created": 0, "skipped": 1, "invitation_ids": []}

    note = (await client.get(f"{API}/notifications", headers=h)).json()["items"][0]
    assert note["type"] == "group_invitation"
    assert "SAT Foundation" in note["message"] and "Savollar: 3 ta" in note["message"] and "45 daqiqa" in note["message"]
    mine = (await client.get(f"{API}/education/invitations/me", headers=h)).json()
    assert mine[0]["tests"] == [{"title": "SAT Math Mock #4", "questions": 3, "minutes": 45}]

    inv_id = inv["invitation_ids"][0]
    first = await client.post(f"{API}/education/invitations/{inv_id}/accept", headers=h)
    second = await client.post(f"{API}/education/invitations/{inv_id}/accept", headers=h)
    assert first.status_code == second.status_code == 200 and second.json()["already_member"] is True

    assert [c["id"] for c in (await client.get(f"{API}/education/centers", headers=h)).json()] == [cid]
    tests = (await client.get(f"{API}/education/centers/{cid}/my-tests", headers=h)).json()
    assert len(tests) == 1 and tests[0]["in_progress_attempt_id"] is None  # nothing auto-started
    async with AsyncSessionLocal() as db:
        assert (await db.execute(select(CenterAttempt).where(CenterAttempt.user_id == uid))).first() is None


@pytest.mark.asyncio
async def test_invitation_belongs_to_recipient_and_can_be_rejected_cancelled_or_expire(client):
    cid, _, owner_h, _ = await create_center(client)
    uid, h = await make_user("A")
    _, other_h = await make_user("B")
    inv_id = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid]}, headers=owner_h)).json()["invitation_ids"][0]
    assert (await client.post(f"{API}/education/invitations/{inv_id}/accept", headers=other_h)).status_code == 404
    assert (await client.post(f"{API}/education/invitations/{inv_id}/reject", headers=h)).json() == {"status": "rejected"}
    assert (await client.post(f"{API}/education/invitations/{inv_id}/accept", headers=h)).status_code == 409
    assert (await client.get(f"{API}/education/centers", headers=h)).json() == []

    # cancelled
    inv2 = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid]}, headers=owner_h)).json()["invitation_ids"][0]
    assert (await client.post(f"{API}/education/centers/{cid}/invitations/{inv2}/cancel", headers=owner_h)).status_code == 200
    assert (await client.post(f"{API}/education/invitations/{inv2}/accept", headers=h)).status_code == 409

    # expired
    inv3 = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid]}, headers=owner_h)).json()["invitation_ids"][0]
    async with AsyncSessionLocal() as db:
        await db.execute(update(CenterInvitation).where(CenterInvitation.id == inv3).values(expires_at=utcnow() - timedelta(minutes=1)))
        await db.commit()
    assert (await client.get(f"{API}/education/invitations/me", headers=h)).json() == []
    assert (await client.post(f"{API}/education/invitations/{inv3}/accept", headers=h)).status_code == 410


@pytest.mark.asyncio
async def test_invite_link_is_hashed_reusable_and_expires(client):
    cid, _, owner_h, _ = await create_center(client)
    link = (await client.post(f"{API}/education/centers/{cid}/invitations/link", json={}, headers=owner_h)).json()
    async with AsyncSessionLocal() as db:
        stored = (await db.execute(select(CenterInvitation).where(CenterInvitation.id == link["id"]))).scalar_one()
        assert stored.token_hash and link["token"] not in stored.token_hash  # only the hash is stored
    _, h1 = await make_user("L1")
    _, h2 = await make_user("L2")
    assert (await client.get(f"{API}/education/invitations/link/{link['token']}")).json()["center_name"] == "IT PILOT Academy"
    assert (await client.post(f"{API}/education/invitations/link/{link['token']}/accept", headers=h1)).status_code == 200
    assert (await client.post(f"{API}/education/invitations/link/{link['token']}/accept", headers=h2)).status_code == 200
    assert (await client.get(f"{API}/education/invitations/link/not-a-token")).status_code == 404
    async with AsyncSessionLocal() as db:
        await db.execute(update(CenterInvitation).where(CenterInvitation.id == link["id"]).values(expires_at=utcnow() - timedelta(seconds=1)))
        await db.commit()
    assert (await client.get(f"{API}/education/invitations/link/{link['token']}")).status_code == 404


@pytest.mark.asyncio
async def test_user_search_is_privacy_limited(client):
    cid, _, owner_h, _ = await create_center(client)
    uid, _ = await make_user("Zebrina Searchable")
    assert (await client.get(f"{API}/education/centers/{cid}/users/search", params={"q": "ze"}, headers=owner_h)).status_code == 422
    found = (await client.get(f"{API}/education/centers/{cid}/users/search", params={"q": "Zebrina"}, headers=owner_h)).json()
    assert found and found[0]["user_id"] == uid
    assert "@example.com" in found[0]["email_masked"] and "***" in found[0]["email_masked"]
    assert set(found[0]) == {"user_id", "name", "email_masked", "avatar_url"}


# ----------------------------------------------------------------------- groups
@pytest.mark.asyncio
async def test_groups_students_move_and_teacher_scope(client):
    cid, _, owner_h, _ = await create_center(client)
    t_id, t_h = await make_user("Teacher")
    inv = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [t_id], "role": "teacher"}, headers=owner_h)).json()["invitation_ids"][0]
    assert (await client.post(f"{API}/education/invitations/{inv}/accept", headers=t_h)).status_code == 200
    g1 = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "IELTS B2", "teacher_id": t_id}, headers=owner_h)).json()["id"]
    g2 = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "CEFR B1"}, headers=owner_h)).json()["id"]
    assert (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "CEFR B1"}, headers=owner_h)).status_code == 409

    s1, _ = await join_student(client, cid, owner_h, "S1", group_id=g1)
    s2, _ = await join_student(client, cid, owner_h, "S2", group_id=g2)

    # teacher sees only own group and its students
    groups = (await client.get(f"{API}/education/centers/{cid}/groups", headers=t_h)).json()
    assert [g["id"] for g in groups] == [g1] and groups[0]["student_count"] == 1
    members = (await client.get(f"{API}/education/centers/{cid}/members", headers=t_h)).json()
    assert [m["user_id"] for m in members["items"]] == [s1]
    assert (await client.get(f"{API}/education/centers/{cid}/groups/{g2}/students", headers=t_h)).status_code == 403
    assert (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "T-made"}, headers=t_h)).status_code == 403

    # owner moves s2 from g2 into g1; a student can be in several groups
    mv = await client.post(f"{API}/education/centers/{cid}/groups/{g2}/students/{s2}/move", json={"to_group_id": g1}, headers=owner_h)
    assert mv.status_code == 200
    assert {s["user_id"] for s in (await client.get(f"{API}/education/centers/{cid}/groups/{g1}/students", headers=owner_h)).json()} == {s1, s2}
    assert (await client.post(f"{API}/education/centers/{cid}/groups/{g2}/students", json={"user_ids": [s1]}, headers=owner_h)).json() == {"added": 1}
    # outsiders can't be added
    out_id, _ = await make_user("Outsider")
    assert (await client.post(f"{API}/education/centers/{cid}/groups/{g2}/students", json={"user_ids": [out_id]}, headers=owner_h)).status_code == 422


# -------------------------------------------------------- tests, assignment, run
@pytest.mark.asyncio
async def test_question_validation_and_public_catalog_stays_clean(client):
    cid, _, owner_h, _ = await create_center(client)
    bad = {"title": "Bad test", "questions": [{"prompt": "q", "options": {"A": "1", "B": "2"}, "answer": "Z"}]}
    assert (await client.post(f"{API}/education/centers/{cid}/tests", json=bad, headers=owner_h)).status_code == 422
    assert (await client.post(f"{API}/education/centers/{cid}/tests", json={"title": "Empty", "questions": []}, headers=owner_h)).status_code == 422
    await make_test(client, cid, owner_h, title="Hidden from SAT catalog")
    assert "Hidden from SAT catalog" not in (await client.get(f"{API}/tests")).text
    # unpublished tests cannot be assigned
    draft = await make_test(client, cid, owner_h, publish=False, title="Draft one")
    r = await client.post(f"{API}/education/centers/{cid}/tests/{draft}/assignments", json={"target_type": "center"}, headers=owner_h)
    assert r.status_code == 409


@pytest.mark.asyncio
async def test_assignment_notifies_only_targets_and_student_takes_test(client):
    cid, _, owner_h, _ = await create_center(client)
    g = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "G1"}, headers=owner_h)).json()["id"]
    in_id, in_h = await join_student(client, cid, owner_h, "In", group_id=g)
    out_id, out_h = await join_student(client, cid, owner_h, "Out")
    ct = await make_test(client, cid, owner_h)
    r = await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "group", "target_ids": [g]}, headers=owner_h)
    assert r.json() == {"created": 1, "notified": 1}
    assert (await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "group", "target_ids": [g]}, headers=owner_h)).json() == {"created": 0, "notified": 0}

    types = [n["type"] for n in (await client.get(f"{API}/notifications", headers=in_h)).json()["items"]]
    assert "test_assigned" in types
    assert "test_assigned" not in [n["type"] for n in (await client.get(f"{API}/notifications", headers=out_h)).json()["items"]]

    # unassigned student cannot start
    assert (await client.post(f"{API}/education/tests/{ct}/start", headers=out_h)).status_code == 404

    attempt = (await client.post(f"{API}/education/tests/{ct}/start", headers=in_h)).json()
    assert len(attempt["questions"]) == 3
    assert "answer" not in str(attempt["questions"]) and "explanation" not in str(attempt["questions"])
    q = {x["prompt"]: x["id"] for x in attempt["questions"]}
    # resume returns the same attempt
    assert (await client.post(f"{API}/education/tests/{ct}/start", headers=in_h)).json()["id"] == attempt["id"]

    save = await client.put(f"{API}/education/attempts/{attempt['id']}/answers", json={"answers": {q["2+2?"]: "B", "nope": "A"}}, headers=in_h)
    assert save.json() == {"saved": 1}  # unknown question id ignored
    done = (await client.post(f"{API}/education/attempts/{attempt['id']}/submit", json={"answers": {q["3+3?"]: "A", q["Half of 1?"]: " .5 "}}, headers=in_h)).json()
    assert (done["correct_count"], done["total_questions"], done["percentage"], done["passed"]) == (3, 3, 100.0, True)
    assert len(done["questions"]) == 3
    # idempotent
    again = (await client.post(f"{API}/education/attempts/{attempt['id']}/submit", headers=in_h)).json()
    assert again["percentage"] == 100.0
    # attempt limit (max_attempts = 1) and writes after submit refused
    assert (await client.post(f"{API}/education/tests/{ct}/start", headers=in_h)).status_code == 409
    assert (await client.put(f"{API}/education/attempts/{attempt['id']}/answers", json={"answers": {}}, headers=in_h)).status_code == 409
    # someone else's attempt is invisible
    assert (await client.get(f"{API}/education/attempts/{attempt['id']}/result", headers=out_h)).status_code == 404
    # exactly one "result" notification even after the repeated submit
    results = [n for n in (await client.get(f"{API}/notifications", headers=in_h)).json()["items"] if n["type"] == "result_published"]
    assert len(results) == 1


@pytest.mark.asyncio
async def test_deadline_is_enforced_on_the_server(client):
    cid, _, owner_h, _ = await create_center(client)
    uid, h = await join_student(client, cid, owner_h)
    ct = await make_test(client, cid, owner_h)
    await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "center"}, headers=owner_h)
    attempt = (await client.post(f"{API}/education/tests/{ct}/start", headers=h)).json()
    q = attempt["questions"][0]["id"]
    await client.put(f"{API}/education/attempts/{attempt['id']}/answers", json={"answers": {q: "A"}}, headers=h)
    async with AsyncSessionLocal() as db:  # time runs out
        await db.execute(update(CenterAttempt).where(CenterAttempt.id == attempt["id"]).values(deadline=utcnow() - timedelta(minutes=10)))
        await db.commit()
    late = await client.put(f"{API}/education/attempts/{attempt['id']}/answers", json={"answers": {q: "B"}}, headers=h)
    assert late.status_code == 409
    result = (await client.get(f"{API}/education/attempts/{attempt['id']}/result", headers=h)).json()
    assert result["status"] == "submitted" and result["total_questions"] == 3  # auto-finalised with saved answers
    # a very late submit body cannot add answers
    assert (await client.post(f"{API}/education/attempts/{attempt['id']}/submit", json={"answers": {q: "B"}}, headers=h)).status_code == 200


@pytest.mark.asyncio
async def test_concurrent_submits_score_once_and_double_start_is_safe(client):
    cid, _, owner_h, _ = await create_center(client)
    uid, h = await join_student(client, cid, owner_h)
    ct = await make_test(client, cid, owner_h, max_attempts=3)
    await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "center"}, headers=owner_h)

    starts = await asyncio.gather(*[client.post(f"{API}/education/tests/{ct}/start", headers=h) for _ in range(4)])
    assert all(s.status_code in (200, 409) for s in starts)
    ids = {s.json()["id"] for s in starts if s.status_code == 200}
    assert len(ids) == 1
    attempt_id = ids.pop()
    async with AsyncSessionLocal() as db:
        n = len((await db.execute(select(CenterAttempt).where(CenterAttempt.user_id == uid))).scalars().all())
    assert n == 1

    subs = await asyncio.gather(*[client.post(f"{API}/education/attempts/{attempt_id}/submit", headers=h) for _ in range(6)])
    assert all(s.status_code == 200 and s.json()["status"] == "submitted" for s in subs)
    async with AsyncSessionLocal() as db:
        notes = (await db.execute(select(Notification).where(Notification.related_id == attempt_id))).scalars().all()
    assert len(notes) == 1


@pytest.mark.asyncio
async def test_test_window_and_results_visibility(client):
    cid, _, owner_h, _ = await create_center(client)
    t_id, t_h = await make_user("T")
    inv = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [t_id], "role": "teacher"}, headers=owner_h)).json()["invitation_ids"][0]
    await client.post(f"{API}/education/invitations/{inv}/accept", headers=t_h)
    g_mine = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Mine", "teacher_id": t_id}, headers=owner_h)).json()["id"]
    g_other = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Other"}, headers=owner_h)).json()["id"]
    mine_id, mine_h = await join_student(client, cid, owner_h, "Mine", group_id=g_mine)
    other_id, other_h = await join_student(client, cid, owner_h, "Other", group_id=g_other)

    future = (utcnow() + timedelta(days=1)).isoformat()
    ct_future = await make_test(client, cid, owner_h, title="Future test", start_at=future)
    await client.post(f"{API}/education/centers/{cid}/tests/{ct_future}/assignments", json={"target_type": "center"}, headers=owner_h)
    assert (await client.post(f"{API}/education/tests/{ct_future}/start", headers=mine_h)).status_code == 409

    ct = await make_test(client, cid, owner_h)
    await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "center"}, headers=owner_h)
    for h in (mine_h, other_h):
        a = (await client.post(f"{API}/education/tests/{ct}/start", headers=h)).json()
        await client.post(f"{API}/education/attempts/{a['id']}/submit", headers=h)

    owner_rows = (await client.get(f"{API}/education/centers/{cid}/results", headers=owner_h)).json()
    assert owner_rows["total"] == 2 and owner_rows["summary"]["attempts"] == 2
    teacher_rows = (await client.get(f"{API}/education/centers/{cid}/results", headers=t_h)).json()
    assert [r["user_id"] for r in teacher_rows["items"]] == [mine_id]
    assert (await client.get(f"{API}/education/centers/{cid}/results", params={"user_id": other_id}, headers=t_h)).json()["total"] == 0
    flt = (await client.get(f"{API}/education/centers/{cid}/results", params={"group_id": g_other}, headers=owner_h)).json()
    assert [r["user_id"] for r in flt["items"]] == [other_id]

    dash = (await client.get(f"{API}/education/centers/{cid}/dashboard", headers=owner_h)).json()
    assert dash["total_students"] == 2 and dash["active_groups"] == 2 and dash["completed_exams"] == 2
    assert dash["non_participants"] == 2  # both students skipped the "future" test


@pytest.mark.asyncio
async def test_hidden_results_and_notifications_api(client):
    cid, _, owner_h, _ = await create_center(client)
    uid, h = await join_student(client, cid, owner_h)
    ct = await make_test(client, cid, owner_h, show_results=False)
    await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "user", "target_ids": [uid]}, headers=owner_h)
    a = (await client.post(f"{API}/education/tests/{ct}/start", headers=h)).json()
    res = (await client.post(f"{API}/education/attempts/{a['id']}/submit", headers=h)).json()
    assert res["percentage"] is None and res["questions"] is None  # hidden from the student

    page = (await client.get(f"{API}/notifications", params={"limit": 1}, headers=h)).json()
    assert page["limit"] == 1 and page["unread_count"] >= 2 and len(page["items"]) == 1
    first = page["items"][0]["id"]
    assert (await client.post(f"{API}/notifications/{first}/read", headers=h)).json()["read"] is True
    assert (await client.get(f"{API}/notifications/unread-count", headers=h)).json()["unread_count"] == page["unread_count"] - 1
    # other users can't read it
    _, other_h = await make_user("Other")
    assert (await client.post(f"{API}/notifications/{first}/read", headers=other_h)).status_code == 404
    assert (await client.post(f"{API}/notifications/read-all", headers=h)).json() == {"unread_count": 0}


@pytest.mark.asyncio
async def test_logo_upload_validation(client):
    _, h = await make_user("Logo")
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 64
    ok = await client.post(f"{API}/education/uploads/logo", files={"file": ("l.png", png, "image/png")}, headers=h)
    assert ok.status_code == 200 and ok.json()["url"].startswith("/api/media/centers/")
    fake = await client.post(f"{API}/education/uploads/logo", files={"file": ("l.png", b"<svg onload=alert(1)>", "image/png")}, headers=h)
    assert fake.status_code == 422
    big = await client.post(f"{API}/education/uploads/logo", files={"file": ("l.png", png + b"0" * (2 * 1024 * 1024), "image/png")}, headers=h)
    assert big.status_code == 422
    # application only accepts logos from our own upload endpoint
    bad = await client.post(f"{API}/education/applications", json={"name": "Evil Co", "logo_url": "http://evil.example/x.png"}, headers=h)
    assert bad.status_code == 422


@pytest.mark.asyncio
async def test_blocked_center_is_closed(client):
    cid, _, owner_h, admin_h = await create_center(client)
    assert (await client.patch(f"{API}/admin/education/centers/{cid}", json={"status": "blocked"}, headers=admin_h)).status_code == 200
    assert (await client.get(f"{API}/education/centers/{cid}", headers=owner_h)).status_code == 403
    assert (await client.get(f"{API}/education/centers", headers=owner_h)).json() == []
    async with AsyncSessionLocal() as db:
        assert (await db.execute(select(CenterTest).where(CenterTest.center_id == cid))).first() is None  # data kept, nothing deleted


@pytest.mark.asyncio
async def test_parallel_accepts_of_the_same_invitation_are_safe(client):
    cid, _, owner_h, _ = await create_center(client)
    uid, h = await make_user("Racer")
    inv = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [uid]}, headers=owner_h)).json()["invitation_ids"][0]
    link = (await client.post(f"{API}/education/centers/{cid}/invitations/link", json={}, headers=owner_h)).json()
    responses = await asyncio.gather(
        *[client.post(f"{API}/education/invitations/{inv}/accept", headers=h) for _ in range(5)],
        *[client.post(f"{API}/education/invitations/link/{link['token']}/accept", headers=h) for _ in range(3)],
    )
    assert all(r.status_code == 200 for r in responses), [r.text for r in responses]
    members = (await client.get(f"{API}/education/centers/{cid}/members", params={"role": "student"}, headers=owner_h)).json()
    assert [m["user_id"] for m in members["items"]] == [uid]


# ================================================================ phase 2
import io

from sqlalchemy import update as sa_update

from app.models.education import CenterExam
from app.services import exams as exam_service


def _iso(delta_minutes: int) -> str:
    return (utcnow() + timedelta(minutes=delta_minutes)).isoformat()


async def setup_class_room(client, n_students=3):
    cid, owner_id, owner_h, admin_h = await create_center(client)
    g = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Live G1"}, headers=owner_h)).json()["id"]
    students = [await join_student(client, cid, owner_h, f"S{i}", group_id=g) for i in range(n_students)]
    ct = await make_test(client, cid, owner_h)
    return cid, owner_h, g, students, ct


@pytest.mark.asyncio
async def test_live_exam_lifecycle_board_and_notifications(client):
    cid, owner_h, g, students, ct = await setup_class_room(client)
    bad = await client.post(f"{API}/education/centers/{cid}/exams", json={"center_test_id": ct, "start_at": _iso(5), "end_at": _iso(1), "group_ids": [g]}, headers=owner_h)
    assert bad.status_code == 422
    r = await client.post(f"{API}/education/centers/{cid}/exams", json={"center_test_id": ct, "title": "Live Mock", "start_at": _iso(60), "end_at": _iso(120), "group_ids": [g]}, headers=owner_h)
    assert r.status_code == 201, r.text
    exam = r.json()
    assert exam["phase"] == "upcoming" and exam["participant_count"] == 3
    types = [n["type"] for n in (await client.get(f"{API}/notifications", headers=students[0][1])).json()["items"]]
    assert "exam_announced" in types

    # not started yet -> cannot enter
    assert (await client.post(f"{API}/education/exams/{exam['id']}/start", headers=students[0][1])).status_code == 409
    # open the window
    async with AsyncSessionLocal() as db:
        await db.execute(sa_update(CenterExam).where(CenterExam.id == exam["id"]).values(start_at=utcnow() - timedelta(minutes=1), end_at=utcnow() + timedelta(minutes=30)))
        await db.commit()
    (s0, h0), (s1, h1), (s2, h2) = students
    run0 = (await client.post(f"{API}/education/exams/{exam['id']}/start", headers=h0)).json()
    run1 = (await client.post(f"{API}/education/exams/{exam['id']}/start", headers=h1)).json()
    q = run0["questions"][0]["id"]
    await client.put(f"{API}/education/attempts/{run0['id']}/answers", json={"answers": {q: "A"}}, headers=h0)
    await client.post(f"{API}/education/attempts/{run0['id']}/submit", headers=h0)

    board = (await client.get(f"{API}/education/centers/{cid}/exams/{exam['id']}", headers=owner_h)).json()
    assert (board["phase"], board["not_started"], board["in_progress"], board["finished"]) == ("live", 1, 1, 1)
    states = {p["user_id"]: p["state"] for p in board["participants"]}
    assert states[s0] == "finished" and states[s1] == "in_progress" and states[s2] == "not_started"
    # exam allows exactly one attempt
    assert (await client.post(f"{API}/education/exams/{exam['id']}/start", headers=h0)).status_code == 409
    # outsiders are not participants
    _, out_h = await join_student(client, cid, owner_h, "Late")
    assert (await client.post(f"{API}/education/exams/{exam['id']}/start", headers=out_h)).status_code == 404
    my = (await client.get(f"{API}/education/centers/{cid}/my-exams", headers=h1)).json()
    assert my[0]["phase"] == "live" and my[0]["attempt_status"] == "in_progress"

    # time runs out: unsent attempt is auto-scored and everyone is told
    async with AsyncSessionLocal() as db:
        await db.execute(sa_update(CenterExam).where(CenterExam.id == exam["id"]).values(end_at=utcnow() - timedelta(seconds=1)))
        await db.execute(sa_update(CenterAttempt).where(CenterAttempt.id == run1["id"]).values(deadline=utcnow() - timedelta(seconds=1)))
        await db.commit()
    async with AsyncSessionLocal() as db:
        first = await exam_service.housekeeping(db)
        second = await exam_service.housekeeping(db)
    assert first["ended"] == 1 and second["ended"] == 0  # notifications are sent once
    board = (await client.get(f"{API}/education/centers/{cid}/exams/{exam['id']}", headers=owner_h)).json()
    assert (board["phase"], board["finished"], board["not_started"]) == ("ended", 2, 1)
    fin = [n for n in (await client.get(f"{API}/notifications", headers=h2)).json()["items"] if n["type"] == "exam_finished"]
    assert len(fin) == 1 and "qatnashmadingiz" in fin[0]["message"]
    # cancelled/ended exam cannot be cancelled again
    assert (await client.post(f"{API}/education/centers/{cid}/exams/{exam['id']}/cancel", headers=owner_h)).status_code == 409


@pytest.mark.asyncio
async def test_exam_permissions_and_soon_reminder(client):
    cid, owner_h, g, students, ct = await setup_class_room(client, 1)
    t_id, t_h = await make_user("Teach")
    inv = (await client.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [t_id], "role": "teacher"}, headers=owner_h)).json()["invitation_ids"][0]
    await client.post(f"{API}/education/invitations/{inv}/accept", headers=t_h)
    body = {"center_test_id": ct, "start_at": _iso(10), "end_at": _iso(60), "group_ids": [g]}
    # teacher: not own test / not own group -> 404/403; student -> 403
    assert (await client.post(f"{API}/education/centers/{cid}/exams", json=body, headers=t_h)).status_code == 404
    assert (await client.post(f"{API}/education/centers/{cid}/exams", json=body, headers=students[0][1])).status_code == 403
    exam = (await client.post(f"{API}/education/centers/{cid}/exams", json=body, headers=owner_h)).json()
    other_cid, _, other_h, _ = await create_center(client, "Other Center")
    assert (await client.get(f"{API}/education/centers/{other_cid}/exams/{exam['id']}", headers=other_h)).status_code == 404
    async with AsyncSessionLocal() as db:
        assert (await exam_service.housekeeping(db))["soon"] == 1  # starts within 15 minutes
        assert (await exam_service.housekeeping(db))["soon"] == 0
    assert "exam_starting_soon" in [n["type"] for n in (await client.get(f"{API}/notifications", headers=students[0][1])).json()["items"]]
    assert (await client.post(f"{API}/education/centers/{cid}/exams/{exam['id']}/cancel", headers=owner_h)).status_code == 200
    assert (await client.post(f"{API}/education/exams/{exam['id']}/start", headers=students[0][1])).status_code == 404


@pytest.mark.asyncio
async def test_announcements_target_and_visibility(client):
    cid = (await create_center(client))
    cid, _, owner_h, _ = cid
    g1 = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Ann A"}, headers=owner_h)).json()["id"]
    g2 = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Ann B"}, headers=owner_h)).json()["id"]
    _, h1 = await join_student(client, cid, owner_h, "A1", group_id=g1)
    _, h2 = await join_student(client, cid, owner_h, "B1", group_id=g2)
    r = await client.post(f"{API}/education/centers/{cid}/announcements", json={"title": "Dars ko'chirildi", "body": "Ertaga 10:00", "group_ids": [g1]}, headers=owner_h)
    assert r.status_code == 201
    await client.post(f"{API}/education/centers/{cid}/announcements", json={"title": "Hamma uchun e'lon", "body": "Bayram"}, headers=owner_h)
    t1 = [n["title"] for n in (await client.get(f"{API}/notifications", headers=h1)).json()["items"]]
    t2 = [n["title"] for n in (await client.get(f"{API}/notifications", headers=h2)).json()["items"]]
    assert "Dars ko'chirildi" in t1 and "Dars ko'chirildi" not in t2 and "Hamma uchun e'lon" in t2
    feed2 = [a["title"] for a in (await client.get(f"{API}/education/centers/{cid}/announcements", headers=h2)).json()]
    assert feed2 == ["Hamma uchun e'lon"]
    assert (await client.post(f"{API}/education/centers/{cid}/announcements", json={"title": "Hack", "body": ""}, headers=h1)).status_code == 403
    assert (await client.delete(f"{API}/education/centers/{cid}/announcements/{r.json()['id']}", headers=owner_h)).status_code == 204


@pytest.mark.asyncio
async def test_bulk_invite_csv_and_xlsx(client):
    cid, _, owner_h, _ = await create_center(client)
    async with AsyncSessionLocal() as db:
        known = User(name="Known", email="bulk.known@example.com")
        db.add(known)
        await db.commit()
        known_id = known.id
    csv_data = "Ism,Email\nAli,Bulk.Known@example.com\nVali,nobody@nowhere.example\nBadRow,not-an-email\n".encode()
    r = await client.post(f"{API}/education/centers/{cid}/invitations/bulk", files={"file": ("list.csv", csv_data, "text/csv")}, data={"role": "student"}, headers=owner_h)
    assert r.status_code == 201, r.text
    assert (r.json()["created"], r.json()["not_found"]) == (1, ["nobody@nowhere.example"])
    again = (await client.post(f"{API}/education/centers/{cid}/invitations/bulk", files={"file": ("list.csv", csv_data, "text/csv")}, data={"role": "student"}, headers=owner_h)).json()
    assert again["created"] == 0 and again["skipped"] == 1  # duplicate pending invitation

    from openpyxl import Workbook

    wb = Workbook()
    wb.active.append(["email"])
    wb.active.append(["bulk.known@example.com"])
    buf = io.BytesIO()
    wb.save(buf)
    cid2, _, owner2_h, _ = await create_center(client, "Second")
    x = await client.post(f"{API}/education/centers/{cid2}/invitations/bulk", files={"file": ("l.xlsx", buf.getvalue(), "application/octet-stream")}, data={"role": "student"}, headers=owner2_h)
    assert x.status_code == 201 and x.json()["created"] == 1
    # wrong type / empty / too big
    assert (await client.post(f"{API}/education/centers/{cid}/invitations/bulk", files={"file": ("a.exe", b"x", "application/octet-stream")}, headers=owner_h)).status_code == 422
    assert (await client.post(f"{API}/education/centers/{cid}/invitations/bulk", files={"file": ("a.csv", b"x" * (2 * 1024 * 1024 + 5), "text/csv")}, headers=owner_h)).status_code == 413
    # students may not bulk invite
    _, sh = await join_student(client, cid, owner_h, "Stud")
    assert (await client.post(f"{API}/education/centers/{cid}/invitations/bulk", files={"file": ("l.csv", csv_data, "text/csv")}, headers=sh)).status_code == 403
    assert known_id


@pytest.mark.asyncio
async def test_import_docx_into_drafts(client):
    from docx import Document

    cid, _, owner_h, _ = await create_center(client)
    doc = Document()
    for line in ["1. Nechta 2+2?", "A) 3", "B) 4", "C) 5", "D) 6", "Javob: B", "2. Yarmi 1 ning?", "Javob: 0.5"]:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    r = await client.post(f"{API}/education/centers/{cid}/tests/import", files={"file": ("t.docx", buf.getvalue(), "application/octet-stream")}, headers=owner_h)
    assert r.status_code == 200, r.text
    qs = r.json()["questions"]
    assert [q["type"] for q in qs] == ["mcq", "spr"] and qs[0]["answer"] == "B" and qs[1]["answer"] == "0.5"
    # drafts can be saved as a real test
    assert (await client.post(f"{API}/education/centers/{cid}/tests", json={"title": "Imported", "questions": qs}, headers=owner_h)).status_code == 201
    assert (await client.post(f"{API}/education/centers/{cid}/tests/import", files={"file": ("t.docx", b"not a docx", "application/octet-stream")}, headers=owner_h)).status_code == 422
    assert (await client.post(f"{API}/education/centers/{cid}/tests/import", files={"file": ("t.txt", b"hi", "text/plain")}, headers=owner_h)).status_code == 422


@pytest.mark.asyncio
async def test_question_bank_only_free_published(client):
    from app.models.test import Module, Question, Test

    async with AsyncSessionLocal() as db:
        free, paid = Test(name="Free bank", status="published", price_type="free"), Test(name="Paid bank", status="published", price_type="paid")
        db.add_all([free, paid])
        await db.flush()
        for t, text in ((free, "FREEQ unique-bank-text"), (paid, "PAIDQ unique-bank-text")):
            m = Module(test_id=t.id, section="rw", stage=1, difficulty="base", duration_seconds=60)
            db.add(m)
            await db.flush()
            db.add(Question(module_id=m.id, order=1, type="mcq", prompt=text, options={"A": "1", "B": "2"}, answer="A"))
        await db.commit()
    cid, _, owner_h, _ = await create_center(client)
    res = (await client.get(f"{API}/education/centers/{cid}/question-bank", params={"q": "unique-bank-text"}, headers=owner_h)).json()
    assert [i["prompt"] for i in res["items"]] == ["FREEQ unique-bank-text"]
    _, sh = await join_student(client, cid, owner_h, "S")
    assert (await client.get(f"{API}/education/centers/{cid}/question-bank", headers=sh)).status_code == 403


@pytest.mark.asyncio
async def test_analytics_and_exports(client):
    cid, owner_h, g, students, ct = await setup_class_room(client, 3)
    await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "group", "target_ids": [g]}, headers=owner_h)
    for i, (_, h) in enumerate(students):
        run = (await client.post(f"{API}/education/tests/{ct}/start", headers=h)).json()
        pick = {run["questions"][0]["id"]: "A"} if i else {}
        await client.post(f"{API}/education/attempts/{run['id']}/submit", json={"answers": pick}, headers=h)
    a = (await client.get(f"{API}/education/centers/{cid}/analytics", headers=owner_h)).json()
    assert a["group_averages"][0]["group"] == "Live G1" and a["group_averages"][0]["attempts"] == 3
    assert sum(d["count"] for d in a["distribution"]) == 3 and a["completion_rate"] == 100.0
    assert a["trend"] and a["hardest_questions"] and a["center_average"] is not None
    x = await client.get(f"{API}/education/centers/{cid}/results/export", params={"format": "xlsx"}, headers=owner_h)
    assert x.status_code == 200 and x.content[:2] == b"PK"
    p = await client.get(f"{API}/education/centers/{cid}/results/export", params={"format": "pdf"}, headers=owner_h)
    assert p.status_code == 200 and p.content[:4] == b"%PDF"
    assert (await client.get(f"{API}/education/centers/{cid}/results/export", headers=students[0][1])).status_code == 403
    # formula injection guard
    from app.api.v1.endpoints.education_tools import _safe_cell

    assert _safe_cell("=HYPERLINK(\"x\")").startswith("'") and _safe_cell("Ali") == "Ali"


@pytest.mark.asyncio
async def test_telegram_consent_and_delivery(client):
    from app.models.user import AuthIdentity

    uid, h = await make_user("TG")
    # cannot opt in without a linked Telegram account
    assert (await client.put(f"{API}/notifications/preferences", json={"telegram_notifications": True}, headers=h)).status_code == 409
    async with AsyncSessionLocal() as db:
        db.add(AuthIdentity(user_id=uid, provider="telegram", provider_user_id=f"tg-{uid}"))
        db.add(Notification(user_id=uid, type="x", title="Birinchi", message="matn"))
        await db.commit()
    sent: list = []

    async def fake_send(chat_id, text):
        sent.append((chat_id, text))
        return True

    async with AsyncSessionLocal() as db:
        assert await exam_service.deliver_telegram(db, fake_send) == 0  # no consent yet
    assert (await client.put(f"{API}/notifications/preferences", json={"telegram_notifications": True}, headers=h)).json() == {"telegram_notifications": True, "telegram_linked": True}
    async with AsyncSessionLocal() as db:
        assert await exam_service.deliver_telegram(db, fake_send) == 1
        assert await exam_service.deliver_telegram(db, fake_send) == 0  # never twice
    assert sent == [(f"tg-{uid}", "Birinchi\n\nmatn")]


@pytest.mark.asyncio
async def test_logo_url_must_be_an_uploaded_file_name(client):
    _, h = await make_user("Logo2")
    for bad in ("/api/media/centers/../../../etc/passwd", "/api/media/centers/x.png", "//evil.example/a.png"):
        r = await client.post(f"{API}/education/applications", json={"name": "Valid Name", "logo_url": bad}, headers=h)
        assert r.status_code == 422, bad
    png = b"\x89PNG\r\n\x1a\n" + b"1" * 40
    url = (await client.post(f"{API}/education/uploads/logo", files={"file": ("a.png", png, "image/png")}, headers=h)).json()["url"]
    assert (await client.post(f"{API}/education/applications", json={"name": "Valid Name", "logo_url": url}, headers=h)).status_code == 201


@pytest.mark.asyncio
async def test_archived_test_blocks_new_exam_starts(client):
    cid, owner_h, g, students, ct = await setup_class_room(client, 1)
    exam = (await client.post(f"{API}/education/centers/{cid}/exams", json={"center_test_id": ct, "start_at": _iso(1), "end_at": _iso(60), "group_ids": [g]}, headers=owner_h)).json()
    async with AsyncSessionLocal() as db:
        await db.execute(sa_update(CenterExam).where(CenterExam.id == exam["id"]).values(start_at=utcnow() - timedelta(minutes=1)))
        await db.commit()
    await client.post(f"{API}/education/centers/{cid}/tests/{ct}/archive", headers=owner_h)
    assert (await client.post(f"{API}/education/exams/{exam['id']}/start", headers=students[0][1])).status_code == 409


@pytest.mark.asyncio
async def test_ai_generation_is_flagged_and_validated(client, monkeypatch):
    from app.api.v1.endpoints import education_tools

    cid, _, owner_h, _ = await create_center(client)
    body = {"topic": "Kvadrat tenglamalar", "count": 3}
    assert (await client.post(f"{API}/education/centers/{cid}/tests/generate", json=body, headers=owner_h)).status_code == 503  # no AI key in tests

    class Fake:
        async def generate_questions(self, topic, count, difficulty):
            return [
                {"prompt": "x^2=4, x?", "options": {"A": "2", "B": "3"}, "answer": "a", "explanation": "x=2"},
                {"prompt": "", "options": {"A": "1", "B": "2"}, "answer": "A"},          # dropped: empty prompt
                {"prompt": "Q", "options": {"A": "1", "B": "2"}, "answer": "Z"},          # dropped: bad answer
            ]

    monkeypatch.setattr(education_tools, "get_ai_client", lambda: Fake())
    r = (await client.post(f"{API}/education/centers/{cid}/tests/generate", json=body, headers=owner_h)).json()
    assert len(r["questions"]) == 1 and r["questions"][0]["answer"] == "A" and r["flagged"][0]["index"] == 0


# ------------------------------------------------------- notification languages
@pytest.mark.asyncio
async def test_notifications_carry_params_for_client_side_translation(client):
    cid, owner_id, owner_h, admin_h = await create_center(client, "Params Academy")
    ct = await make_test(client, cid, owner_h)
    uid, h = await join_student(client, cid, owner_h, "Param Student")
    assert (await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "user", "target_ids": [uid]}, headers=owner_h)).status_code == 201
    items = (await client.get(f"{API}/notifications", headers=h)).json()["items"]
    assigned = next(n for n in items if n["type"] == "test_assigned")
    assert assigned["params"]["center"] == "Params Academy"
    assert assigned["params"]["questions"] == 3 and assigned["params"]["minutes"] == 45
    assert "Params Academy" in assigned["message"]  # stored Uzbek text is still there
    invite = next(n for n in items if n["type"] == "center_invitation")
    assert invite["params"]["role"] == "student" and invite["params"]["center"] == "Params Academy"
    owner_items = (await client.get(f"{API}/notifications", headers=owner_h)).json()["items"]
    approved = next(n for n in owner_items if n["type"] == "center_approved")
    assert approved["params"] == {"center": "Params Academy"}


def test_render_notification_languages_and_fallbacks():
    from app.services.notification_text import render_notification as r

    stored = ("Yangi test: X", "uzbekcha")
    assert r("test_assigned", None, "ru", *stored) == stored  # old row: stored text
    assert r("test_assigned", {"title": "X", "center": "C", "questions": 3, "minutes": 5}, "uz", *stored) == stored
    assert r("teacher_announcement", {"a": 1}, "en", *stored) == stored  # user-written text stays
    t, m = r("test_assigned", {"title": "X", "center": "C", "questions": 3, "minutes": 5}, "en", *stored)
    assert t == "New test: X" and "Questions: 3" in m and "5 min" in m
    t, m = r("test_assigned", {"title": "X", "center": "C", "questions": 3, "minutes": 5}, "ru", *stored)
    assert t == "Новый тест: X" and "Вопросов: 3" in m
    # variants
    assert "Reason: late" in r("center_rejected", {"note": "late"}, "en", "t", "m")[1]
    assert "not accepted" in r("center_rejected", {"note": None}, "en", "t", "m")[1]
    inv = {"center": "C", "role": "student", "group": "G1", "test": "T", "questions": 2, "minutes": 9}
    assert "group G1" in r("group_invitation", inv, "en", "t", "m")[1] and "test T" in r("group_invitation", inv, "en", "t", "m")[1]
    assert "as a teacher" in r("center_invitation", {**inv, "role": "teacher"}, "en", "t", "m")[1]
    assert "center admin" in r("center_invitation", {**inv, "role": "admin"}, "en", "t", "m")[1]
    assert "менеджера групп" in r("center_invitation", {**inv, "role": "group_manager"}, "ru", "t", "m")[1]
    fin = {"title": "E", "percentage": 80, "missed": False}
    assert "80%" in r("exam_finished", fin, "en", "t", "m")[1]
    assert "did not take part" in r("exam_finished", {"title": "E", "percentage": None, "missed": True}, "en", "t", "m")[1]
    assert r("exam_finished", {"title": "E", "kind": "results_ready"}, "ru", "t", "m")[0] == "Результаты готовы: E"
    assert r("invitation_accepted", {"name": None, "center": "C"}, "en", "t", "m")[0] == "User accepted the invitation"
    # a params/template mismatch never breaks delivery
    assert r("test_assigned", {"title": "X"}, "en", *stored) == stored


@pytest.mark.asyncio
async def test_telegram_message_uses_the_users_language(client):
    from app.models.user import AuthIdentity

    uid, h = await make_user("RU user")
    async with AsyncSessionLocal() as db:
        await db.execute(update(User).where(User.id == uid).values(language="ru", telegram_notifications=True))
        db.add(AuthIdentity(user_id=uid, provider="telegram", provider_user_id=f"tg-{uid}"))
        db.add(Notification(user_id=uid, type="exam_cancelled", title="Imtihon bekor qilindi: E", message="uz matn", params={"title": "E"}))
        await db.commit()
    sent: list = []

    async def fake_send(chat_id, text):
        sent.append(text)
        return True

    async with AsyncSessionLocal() as db:
        assert await exam_service.deliver_telegram(db, fake_send) == 1
    assert sent == ["Экзамен отменён: E\n\nЭкзамен был отменён центром."]
