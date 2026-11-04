"""Parent portal: verified guardian links, scope of what a guardian sees."""

from datetime import timedelta

import pytest
from sqlalchemy import update

from app.core.database import AsyncSessionLocal
from app.core.time import utcnow
from app.models.education import CenterTest, GuardianInvite
from tests.test_education import API, create_center, join_student, make_test, make_user, rate_limit
from tests.test_education_roles_plans import join_staff, set_plan


@pytest.fixture(autouse=True)
def _reset_limits():
    rate_limit.reset()


async def new_code(client, student_h) -> str:
    rate_limit.reset()  # the per-hour cap has its own test; helpers must not trip it
    r = await client.post(f"{API}/me/guardians/code", headers=student_h)
    assert r.status_code == 200, r.text
    return r.json()["code"]


async def link_by_code(client, student_h, guardian_h, relationship="mother") -> str:
    code = await new_code(client, student_h)
    r = await client.post(f"{API}/parent/links/redeem", json={"code": code, "relationship": relationship}, headers=guardian_h)
    assert r.status_code == 201, r.text
    assert r.json()["status"] == "pending"
    return r.json()["link_id"]


async def take_test(client, cid, owner_h, student_id, student_h, title="Math", show_results=True, answer="B", subject=None):
    ct = await make_test(client, cid, owner_h, title=title, show_results=show_results, subject=subject)
    assert (await client.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "user", "target_ids": [student_id]}, headers=owner_h)).status_code == 201
    run = (await client.post(f"{API}/education/tests/{ct}/start", headers=student_h)).json()
    q = run["questions"][0]["id"]
    await client.put(f"{API}/education/attempts/{run['id']}/answers", json={"answers": {q: answer}}, headers=student_h)
    assert (await client.post(f"{API}/education/attempts/{run['id']}/submit", headers=student_h)).status_code == 200
    return ct


# --------------------------------------------------------------- child-code path
@pytest.mark.asyncio
async def test_child_code_flow_needs_the_students_confirmation(client):
    sid, sh = await make_user("Child One")
    gid, gh = await make_user("Parent One")
    link = await link_by_code(client, sh, gh)

    # pending: listed, but no data and no detail
    kids = (await client.get(f"{API}/parent/children", headers=gh)).json()
    assert len(kids) == 1 and kids[0]["status"] == "pending" and kids[0]["tests_completed"] is None
    assert (await client.get(f"{API}/parent/children/{sid}", headers=gh)).status_code == 404
    # the student sees the request and a notification, with the guardian's name
    mine = (await client.get(f"{API}/me/guardians", headers=sh)).json()
    assert mine[0]["status"] == "pending" and mine[0]["guardian_name"] == "Parent One" and "@" in mine[0]["guardian_email_masked"]
    assert "guardian_request" in [n["type"] for n in (await client.get(f"{API}/notifications", headers=sh)).json()["items"]]
    # nobody else can confirm it
    assert (await client.post(f"{API}/me/guardians/{link}/confirm", headers=gh)).status_code == 404
    other_id, other_h = await make_user("Stranger")
    assert (await client.post(f"{API}/me/guardians/{link}/confirm", headers=other_h)).status_code == 404

    assert (await client.post(f"{API}/me/guardians/{link}/confirm", headers=sh)).json()["status"] == "active"
    assert (await client.post(f"{API}/me/guardians/{link}/confirm", headers=sh)).status_code == 409  # once
    detail = await client.get(f"{API}/parent/children/{sid}", headers=gh)
    assert detail.status_code == 200 and detail.json()["name"] == "Child One" and detail.json()["relationship"] == "mother"
    assert "guardian_active" in [n["type"] for n in (await client.get(f"{API}/notifications", headers=gh)).json()["items"]]
    # an unrelated user still gets nothing
    assert (await client.get(f"{API}/parent/children/{sid}", headers=other_h)).status_code == 404


@pytest.mark.asyncio
async def test_codes_are_single_use_expiring_uniform_and_rate_limited(client):
    sid, sh = await make_user("Child Two")
    gid, gh = await make_user("Parent Two")
    code = await new_code(client, sh)
    assert (await client.post(f"{API}/parent/links/redeem", json={"code": code.lower().replace("-", " ")}, headers=gh)).status_code == 201  # tolerant input
    other_id, other_h = await make_user("Late parent")
    assert (await client.post(f"{API}/parent/links/redeem", json={"code": code}, headers=other_h)).status_code == 404  # already used
    # a new code replaces the unused one; an expired one is refused
    c2 = await new_code(client, sh)
    async with AsyncSessionLocal() as db:
        await db.execute(update(GuardianInvite).where(GuardianInvite.student_id == sid, GuardianInvite.used_at.is_(None)).values(expires_at=utcnow() - timedelta(minutes=1)))
        await db.commit()
    expired = await client.post(f"{API}/parent/links/redeem", json={"code": c2}, headers=other_h)
    wrong = await client.post(f"{API}/parent/links/redeem", json={"code": "ZZZZ-ZZZZ"}, headers=other_h)
    assert expired.status_code == wrong.status_code == 404 and expired.json() == wrong.json()  # nothing to probe
    # guessing is throttled per user
    statuses = [(await client.post(f"{API}/parent/links/redeem", json={"code": f"AAAA-AAA{i}"}, headers=other_h)).status_code for i in range(6)]
    assert 429 in statuses


@pytest.mark.asyncio
async def test_no_self_link_no_duplicates_and_a_limit_of_four(client):
    sid, sh = await make_user("Child Three")
    assert (await client.post(f"{API}/parent/links/redeem", json={"code": await new_code(client, sh)}, headers=sh)).status_code == 422
    gid, gh = await make_user("Parent Three")
    await link_by_code(client, sh, gh)
    dup = await client.post(f"{API}/parent/links/redeem", json={"code": await new_code(client, sh)}, headers=gh)
    assert dup.status_code == 409
    for i in range(3):
        _, h = await make_user(f"Extra {i}")
        await link_by_code(client, sh, h)
    _, h5 = await make_user("Fifth")
    full = await client.post(f"{API}/parent/links/redeem", json={"code": await new_code(client, sh)}, headers=h5)
    assert full.status_code == 409


@pytest.mark.asyncio
async def test_either_side_can_end_the_link_and_it_can_be_requested_again(client):
    sid, sh = await make_user("Child Four")
    gid, gh = await make_user("Parent Four")
    link = await link_by_code(client, sh, gh)
    await client.post(f"{API}/me/guardians/{link}/confirm", headers=sh)
    assert (await client.post(f"{API}/me/guardians/{link}/revoke", headers=sh)).json()["status"] == "revoked"
    assert (await client.get(f"{API}/parent/children/{sid}", headers=gh)).status_code == 404
    assert (await client.get(f"{API}/parent/children", headers=gh)).json() == []
    assert "guardian_revoked" in [n["type"] for n in (await client.get(f"{API}/notifications", headers=gh)).json()["items"]]
    # ask again, confirm again, then the guardian leaves on their own
    link2 = await link_by_code(client, sh, gh)
    assert link2 == link  # same pair, re-opened
    await client.post(f"{API}/me/guardians/{link2}/confirm", headers=sh)
    assert (await client.post(f"{API}/parent/links/{link2}/revoke", headers=gh)).json()["status"] == "revoked"
    assert (await client.post(f"{API}/parent/links/{link2}/revoke", headers=gh)).status_code == 409
    # a student can refuse a pending request
    link3 = await link_by_code(client, sh, gh)
    assert (await client.post(f"{API}/me/guardians/{link3}/reject", headers=sh)).json()["status"] == "rejected"


# --------------------------------------------------------------- what is visible
@pytest.mark.asyncio
async def test_guardian_sees_released_center_results_only(client):
    cid, _, owner_h, _ = await create_center(client, "Parents Academy")
    sid, sh = await join_student(client, cid, owner_h, "Kid In Center")
    await take_test(client, cid, owner_h, sid, sh, title="Released test", show_results=True, answer="B")
    await take_test(client, cid, owner_h, sid, sh, title="Hidden test", show_results=False, answer="A")
    gid, gh = await make_user("Parent Five")
    link = await link_by_code(client, sh, gh)
    await client.post(f"{API}/me/guardians/{link}/confirm", headers=sh)

    d = (await client.get(f"{API}/parent/children/{sid}", headers=gh)).json()
    assert [c["name"] for c in d["centers"]] == ["Parents Academy"]
    by_title = {r["test_title"]: r for r in d["results"]}
    assert by_title["Released test"]["released"] is True and by_title["Released test"]["percentage"] is not None
    assert by_title["Hidden test"]["released"] is False and by_title["Hidden test"]["percentage"] is None and by_title["Hidden test"]["passed"] is None
    assert d["tests_completed"] == 2 and d["average_percentage"] == by_title["Released test"]["percentage"]  # hidden score not averaged
    assert len(d["trend"]) == 1
    # no answers, questions or attempt ids leak
    raw = str(d)
    assert "attempt_id" not in raw and "answer" not in raw and "prompt" not in raw and "question" not in raw
    kid = (await client.get(f"{API}/parent/children", headers=gh)).json()[0]
    assert kid["tests_completed"] == 2 and kid["centers"] == ["Parents Academy"]


@pytest.mark.asyncio
async def test_a_guardian_of_one_child_never_sees_another_child(client):
    cid, _, owner_h, _ = await create_center(client, "Siblings Academy")
    a_id, a_h = await join_student(client, cid, owner_h, "Kid A")
    b_id, b_h = await join_student(client, cid, owner_h, "Kid B")
    gid, gh = await make_user("Parent Six")
    await client.post(f"{API}/me/guardians/{await link_by_code(client, a_h, gh)}/confirm", headers=a_h)
    assert (await client.get(f"{API}/parent/children/{a_id}", headers=gh)).status_code == 200
    assert (await client.get(f"{API}/parent/children/{b_id}", headers=gh)).status_code == 404
    assert [k["student_id"] for k in (await client.get(f"{API}/parent/children", headers=gh)).json()] == [a_id]


# --------------------------------------------------------------- center path
@pytest.mark.asyncio
async def test_center_invite_needs_the_centers_confirmation_and_is_center_scoped(client):
    cid, _, owner_h, _ = await create_center(client, "Vouch Academy")
    other, _, other_owner_h, _ = await create_center(client, "Other Academy")
    sid, sh = await join_student(client, cid, owner_h, "Vouched Kid")
    await take_test(client, cid, owner_h, sid, sh, title="Own center test")
    # a second center the child belongs to must stay invisible to a center-scoped link
    inv_o = await client.post(f"{API}/education/centers/{other}/invitations", json={"user_ids": [sid]}, headers=other_owner_h)
    await client.post(f"{API}/education/invitations/{inv_o.json()['invitation_ids'][0]}/accept", headers=sh)

    # cross-tenant: another center's staff cannot invite for this student
    assert (await client.post(f"{API}/education/centers/{other}/students/{sid}/guardian-invites", headers=other_owner_h)).status_code == 201  # their own member
    stranger_id, _ = await make_user("Not a member")
    assert (await client.post(f"{API}/education/centers/{cid}/students/{stranger_id}/guardian-invites", headers=owner_h)).status_code == 404

    token = (await client.post(f"{API}/education/centers/{cid}/students/{sid}/guardian-invites", headers=owner_h)).json()["token"]
    gid, gh = await make_user("Parent Seven")
    prev = (await client.get(f"{API}/parent/invites/{token}", headers=gh)).json()
    assert prev["center_name"] == "Vouch Academy" and prev["student_first_name"] == "Vouched"
    assert (await client.get(f"{API}/parent/invites/not-a-token", headers=gh)).status_code == 404
    acc = await client.post(f"{API}/parent/invites/{token}/accept", json={"relationship": "father"}, headers=gh)
    assert acc.status_code == 201 and acc.json()["status"] == "verification_required"
    assert (await client.post(f"{API}/parent/invites/{token}/accept", json={}, headers=gh)).status_code == 404  # single use
    assert (await client.get(f"{API}/parent/children/{sid}", headers=gh)).status_code == 404  # not yet

    # the student cannot shortcut the center, the center sees the request, other centers do not
    link = acc.json()["link_id"]
    assert (await client.post(f"{API}/me/guardians/{link}/confirm", headers=sh)).status_code == 409
    rows = (await client.get(f"{API}/education/centers/{cid}/guardian-links", headers=owner_h)).json()
    assert [r["link_id"] for r in rows] == [link] and rows[0]["status"] == "verification_required"
    assert (await client.get(f"{API}/education/centers/{other}/guardian-links", headers=other_owner_h)).json() == []
    assert (await client.post(f"{API}/education/centers/{other}/guardian-links/{link}/confirm", headers=other_owner_h)).status_code == 404
    assert "guardian_confirm_needed" in [n["type"] for n in (await client.get(f"{API}/notifications", headers=owner_h)).json()["items"]]

    assert (await client.post(f"{API}/education/centers/{cid}/guardian-links/{link}/confirm", headers=owner_h)).json()["status"] == "active"
    d = (await client.get(f"{API}/parent/children/{sid}", headers=gh)).json()
    assert [c["name"] for c in d["centers"]] == ["Vouch Academy"]  # not "Other Academy"
    assert [r["test_title"] for r in d["results"]] == ["Own center test"]
    assert "guardian_linked" in [n["type"] for n in (await client.get(f"{API}/notifications", headers=sh)).json()["items"]]
    # the student can still end it
    assert (await client.post(f"{API}/me/guardians/{link}/revoke", headers=sh)).json()["status"] == "revoked"
    assert (await client.get(f"{API}/parent/children/{sid}", headers=gh)).status_code == 404


@pytest.mark.asyncio
async def test_group_scoped_staff_only_vouch_for_their_own_students_and_plan_gates_it(client):
    cid, _, owner_h, admin_h = await create_center(client, "Scope Academy")
    mine = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Mine G"}, headers=owner_h)).json()["id"]
    theirs = (await client.post(f"{API}/education/centers/{cid}/groups", json={"name": "Theirs G"}, headers=owner_h)).json()["id"]
    _, gm_h = await join_staff(client, cid, owner_h, "group_manager", "GM", group_id=mine)
    s_mine, _ = await join_student(client, cid, owner_h, "Mine K", group_id=mine)
    s_other, _ = await join_student(client, cid, owner_h, "Other K", group_id=theirs)
    assert (await client.post(f"{API}/education/centers/{cid}/students/{s_mine}/guardian-invites", headers=gm_h)).status_code == 201
    assert (await client.post(f"{API}/education/centers/{cid}/students/{s_other}/guardian-invites", headers=gm_h)).status_code == 404
    # Starter has no parent features, Growth does
    await set_plan(client, admin_h, cid, "starter")
    assert (await client.post(f"{API}/education/centers/{cid}/students/{s_mine}/guardian-invites", headers=owner_h)).status_code == 402
    await set_plan(client, admin_h, cid, "growth")
    assert (await client.post(f"{API}/education/centers/{cid}/students/{s_mine}/guardian-invites", headers=owner_h)).status_code == 201


@pytest.mark.asyncio
async def test_center_invite_dies_when_the_student_leaves_or_it_expires(client):
    cid, _, owner_h, _ = await create_center(client, "Leave Academy")
    sid, sh = await join_student(client, cid, owner_h, "Leaver")
    t1 = (await client.post(f"{API}/education/centers/{cid}/students/{sid}/guardian-invites", headers=owner_h)).json()["token"]
    t2 = (await client.post(f"{API}/education/centers/{cid}/students/{sid}/guardian-invites", headers=owner_h)).json()["token"]
    gid, gh = await make_user("Parent Eight")
    async with AsyncSessionLocal() as db:
        from app.services.education import hash_token

        await db.execute(update(GuardianInvite).where(GuardianInvite.token_hash == hash_token(t1)).values(expires_at=utcnow() - timedelta(minutes=1)))
        await db.commit()
    assert (await client.post(f"{API}/parent/invites/{t1}/accept", json={}, headers=gh)).status_code == 404  # expired
    assert (await client.delete(f"{API}/education/centers/{cid}/members/{sid}", headers=owner_h)).status_code == 204
    assert (await client.post(f"{API}/parent/invites/{t2}/accept", json={}, headers=gh)).status_code == 404  # no longer a member


@pytest.mark.asyncio
async def test_code_creation_is_throttled_and_texts_exist_in_all_languages(client):
    from app.services.notification_text import render_notification as r

    sid, sh = await make_user("Throttled")
    codes = [(await client.post(f"{API}/me/guardians/code", headers=sh)).status_code for _ in range(7)]
    assert codes[:5] == [200] * 5 and 429 in codes[5:]
    for typ, params in (("guardian_request", {"guardian": "Ali"}), ("guardian_active", {"student": "Vali"}), ("guardian_rejected", {"student": None}),
                        ("guardian_revoked", {"name": "Ali"}), ("guardian_confirm_needed", {"guardian": "A", "student": "B", "center": "C"}),
                        ("guardian_linked", {"center": "C"})):
        for lang in ("en", "ru"):
            assert r(typ, params, lang, "uz", "uz") != ("uz", "uz"), (typ, lang)
