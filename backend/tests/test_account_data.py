"""Self-service export and account deletion (anonymisation)."""

import pytest
from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.education import CenterMember, GuardianLink
from app.models.notification import Notification
from app.models.user import AuthIdentity, Session, User
from app.services import rate_limit
from tests.test_education import API, create_center, join_student, make_user
from tests.test_guardians import link_by_code, take_test


@pytest.fixture(autouse=True)
def _reset_limits():
    rate_limit.reset()


async def delete(client, headers, confirm="DELETE"):
    return await client.request("DELETE", f"{API}/users/me", json={"confirm": confirm}, headers=headers)


@pytest.mark.asyncio
async def test_export_contains_own_data_and_no_secrets(client):
    cid, _, owner_h, _ = await create_center(client, "Export Centre")
    sid, sh = await join_student(client, cid, owner_h, "Exporter")
    await take_test(client, cid, owner_h, sid, sh)

    r = await client.get(f"{API}/users/me/export", headers=sh)
    assert r.status_code == 200
    assert "attachment" in r.headers["content-disposition"]
    data = r.json()
    assert data["profile"]["id"] == sid and data["profile"]["name"] == "Exporter"
    assert len(data["centre_memberships"]) == 1
    assert len(data["centre_test_attempts"]) == 1
    text = r.text
    for secret in ("refresh_token_hash", "token_hash", "raw_profile"):
        assert secret not in text
    # only your own rows
    _, other_h = await make_user("Someone Else")
    other = (await client.get(f"{API}/users/me/export", headers=other_h)).json()
    assert other["centre_memberships"] == [] and other["centre_test_attempts"] == []
    assert (await client.get(f"{API}/users/me/export")).status_code == 401


@pytest.mark.asyncio
async def test_delete_requires_exact_confirmation(client):
    _, h = await make_user("Careful")
    assert (await delete(client, h, confirm="yes")).status_code == 422
    assert (await client.request("DELETE", f"{API}/users/me", headers=h)).status_code == 422
    assert (await client.get(f"{API}/users/me", headers=h)).status_code == 200  # still alive


@pytest.mark.asyncio
async def test_delete_anonymises_and_removes_links_but_keeps_results(client):
    cid, _, owner_h, _ = await create_center(client, "Delete Centre")
    sid, sh = await join_student(client, cid, owner_h, "Leaver")
    _, gh = await make_user("Parent Leaver")
    await link_by_code(client, sh, gh)
    await take_test(client, cid, owner_h, sid, sh)

    async with AsyncSessionLocal() as db:
        db.add(AuthIdentity(user_id=sid, provider="google", provider_user_id=f"g-{sid}", raw_profile={}))
        await db.commit()

    r = await delete(client, sh)
    assert r.status_code == 204

    async with AsyncSessionLocal() as db:
        user = await db.get(User, sid)
        assert user.name == "Deleted account" and user.email is None and user.phone is None
        assert user.role == "deleted"
        assert (await db.execute(select(AuthIdentity).where(AuthIdentity.user_id == sid))).first() is None
        assert (await db.execute(select(Session).where(Session.user_id == sid))).first() is None
        assert (await db.execute(select(Notification).where(Notification.user_id == sid))).first() is None
        assert (await db.execute(select(CenterMember).where(CenterMember.user_id == sid))).first() is None
        assert (await db.execute(select(GuardianLink).where(GuardianLink.student_id == sid))).first() is None

    # the old access token no longer works, and the centre keeps an anonymous result
    assert (await client.get(f"{API}/users/me", headers=sh)).status_code == 401
    members = (await client.get(f"{API}/education/centers/{cid}/members", headers=owner_h)).json()
    assert sid not in str(members)
    # the parent loses the child
    assert (await client.get(f"{API}/parent/children", headers=gh)).json() == []


@pytest.mark.asyncio
async def test_active_centre_owner_and_staff_cannot_self_delete(client):
    _, _, owner_h, _ = await create_center(client, "Owner Blocks")
    r = await delete(client, owner_h)
    assert r.status_code == 409 and "markaz" in r.json()["detail"].lower()
    assert (await client.get(f"{API}/users/me", headers=owner_h)).status_code == 200

    _, admin_h = await make_user("Admin Keep", role="admin")
    assert (await delete(client, admin_h)).status_code == 409


@pytest.mark.asyncio
async def test_delete_is_rate_limited(client):
    _, h = await make_user("Spam")
    for _ in range(3):
        await delete(client, h, confirm="no")
    assert (await delete(client, h, confirm="no")).status_code == 429
