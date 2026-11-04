"""Phase D: guardian notifications (portal + opt-in Telegram queue) and reports."""

from datetime import timedelta

import pytest
from sqlalchemy import select, update

from app.core.database import AsyncSessionLocal
from app.core.time import utcnow
from app.models.education import GuardianDelivery, GuardianPreference
from app.models.notification import Notification
from app.models.user import AuthIdentity, User
from app.services import parent_notifications as pn
from app.core.time import as_aware  # noqa: F401
from tests.test_education import API, _iso, create_center, join_student, make_test, make_user, rate_limit
from tests.test_education_roles_plans import join_staff, set_plan
from tests.test_guardians import link_by_code, take_test


@pytest.fixture(autouse=True)
async def _clean_queue():
    """The worker drains the whole queue, so rows left by other tests must not leak in."""
    rate_limit.reset()
    async with AsyncSessionLocal() as db:
        await db.execute(update(GuardianDelivery).where(GuardianDelivery.status.in_(("queued", "sending"))).values(status="skipped"))
        await db.commit()
    yield


async def active_guardian(client, student_h, name="Parent", language="uz", telegram=True, **prefs):
    """A guardian with an active link; optionally with Telegram linked and switched on."""
    gid, gh = await make_user(name)
    link = await link_by_code(client, student_h, gh)
    assert (await client.post(f"{API}/me/guardians/{link}/confirm", headers=student_h)).status_code == 200
    async with AsyncSessionLocal() as db:
        await db.execute(update(User).where(User.id == gid).values(language=language))
        if telegram:
            db.add(AuthIdentity(user_id=gid, provider="telegram", provider_user_id=f"tg-{gid}"))
        await db.commit()
    if telegram or prefs:
        body = {"telegram_enabled": telegram, **prefs}
        r = await client.put(f"{API}/parent/preferences", json=body, headers=gh)
        assert r.status_code == 200, r.text
    return gid, gh


async def deliveries(guardian_id=None):
    async with AsyncSessionLocal() as db:
        q = select(GuardianDelivery).order_by(GuardianDelivery.created_at)
        if guardian_id:
            q = q.where(GuardianDelivery.guardian_id == guardian_id)
        return list((await db.execute(q)).scalars().all())


async def run_worker(send, now=None):
    async with AsyncSessionLocal() as db:
        return await pn.deliver_due(db, send, now)


class Outbox:
    def __init__(self, *errors):
        self.sent, self.errors = [], list(errors)

    async def __call__(self, chat_id, text):
        if self.errors:
            err = self.errors.pop(0)
            if err is not None:
                raise err
        self.sent.append((chat_id, text))


async def setup_child(client, name="Kid"):
    cid, _, owner_h, admin_h = await create_center(client, f"{name} Academy")
    sid, sh = await join_student(client, cid, owner_h, name)
    return cid, owner_h, admin_h, sid, sh


# ------------------------------------------------------------ preferences
@pytest.mark.asyncio
async def test_preferences_default_to_off_and_telegram_needs_a_linked_chat(client):
    gid, gh = await make_user("Fresh parent")
    p = (await client.get(f"{API}/parent/preferences", headers=gh)).json()
    assert p["telegram_enabled"] is False and p["include_scores"] is False and p["weekly_report"] == "off" and p["telegram_linked"] is False
    assert p["notify_exams"] and p["notify_results"] and p["notify_announcements"]
    assert (await client.put(f"{API}/parent/preferences", json={"telegram_enabled": True}, headers=gh)).status_code == 409
    assert (await client.put(f"{API}/parent/preferences", json={"weekly_report": "daily"}, headers=gh)).status_code == 422
    r = await client.put(f"{API}/parent/preferences", json={"weekly_report": "weekly", "include_scores": True}, headers=gh)
    assert r.json()["weekly_report"] == "weekly" and r.json()["include_scores"] is True


# ------------------------------------------------------------ events
@pytest.mark.asyncio
async def test_result_event_feeds_the_portal_and_queues_telegram_without_scores(client):
    cid, owner_h, _, sid, sh = await setup_child(client, "Anvar")
    gid, gh = await active_guardian(client, sh, "Mom", language="en")
    ct = await take_test(client, cid, owner_h, sid, sh, title="SAT Math Mock", show_results=True)
    feed = (await client.get(f"{API}/notifications", headers=gh)).json()["items"]
    item = next(n for n in feed if n["type"] == "parent_result_published")
    assert item["params"]["child"] == "Anvar" and item["params"]["title"] == "SAT Math Mock" and item["action_url"].startswith("/parent/children/")
    queued = await deliveries(gid)
    assert [d.event for d in queued] == ["result_published"] and queued[0].status == "queued"

    out = Outbox()
    assert (await run_worker(out))["sent"] == 1
    chat, text = out.sent[0]
    assert chat == f"tg-{gid}" and "Education report" in text and "Anvar" in text and "/parent/children/" in text and "/parent_off" in text
    assert "%" not in text and "Score" not in text  # no score unless the guardian opted in
    assert (await deliveries(gid))[0].status == "sent"
    assert (await run_worker(out))["sent"] == 0  # never twice

    # the generic Telegram copier must leave parent items alone (no double messages)
    from app.services.exams import deliver_telegram

    leaked = []

    async def spy(chat_id, text):
        leaked.append(text)
        return True

    async with AsyncSessionLocal() as db:
        await db.execute(update(User).where(User.id == gid).values(telegram_notifications=True))
        await db.commit()
        await deliver_telegram(db, spy)
    assert not any("SAT Math Mock" in t for t in leaked)  # parent items are not copied by the generic path


@pytest.mark.asyncio
async def test_scores_in_telegram_only_when_opted_in_and_released(client):
    cid, owner_h, _, sid, sh = await setup_child(client, "Dilya")
    gid, gh = await active_guardian(client, sh, "Dad", language="uz", include_scores=True)
    await take_test(client, cid, owner_h, sid, sh, title="Released", show_results=True, answer="B")
    await take_test(client, cid, owner_h, sid, sh, title="Hidden", show_results=False, answer="B")
    out = Outbox()
    await run_worker(out)
    texts = [t for _, t in out.sent]
    assert len(texts) == 2
    released = next(t for t in texts if "Natija:" in t)
    assert "Dilya" in released
    hidden = next(t for t in texts if "Natija:" not in t)
    assert "test topshirdi" in hidden  # completed, but the center did not release the score
    # portal feed: the hidden score is never in params either
    feed = (await client.get(f"{API}/notifications", headers=gh)).json()["items"]
    assert [n["params"]["percentage"] for n in feed if n["type"] == "parent_test_completed"] == [None]


@pytest.mark.asyncio
async def test_no_notifications_without_an_active_link_or_when_category_is_off(client):
    cid, owner_h, _, sid, sh = await setup_child(client, "Bek")
    pending_id, pending_h = await make_user("Pending parent")
    await link_by_code(client, sh, pending_h)  # still pending
    off_id, off_h = await active_guardian(client, sh, "Results off", notify_results=False)
    on_id, on_h = await active_guardian(client, sh, "Results on")
    await take_test(client, cid, owner_h, sid, sh)
    await_items = {}
    for key, h in (("pending", pending_h), ("off", off_h), ("on", on_h)):
        await_items[key] = (await client.get(f"{API}/notifications", headers=h)).json()["items"]
    assert not any(n["type"].startswith("parent_") for n in await_items["pending"])
    assert not any(n["type"] == "parent_result_published" for n in await_items["off"])
    assert any(n["type"] == "parent_result_published" for n in await_items["on"])
    assert [d.guardian_id for d in await deliveries() if d.student_id == sid] == [on_id]


@pytest.mark.asyncio
async def test_center_scope_and_plan_feature_gate_parent_events(client):
    cid, owner_h, admin_h, sid, sh = await setup_child(client, "Cher")
    other_cid, _, other_owner_h, _ = await create_center(client, "Second Center")
    inv = await client.post(f"{API}/education/centers/{other_cid}/invitations", json={"user_ids": [sid]}, headers=other_owner_h)
    await client.post(f"{API}/education/invitations/{inv.json()['invitation_ids'][0]}/accept", headers=sh)
    # a guardian linked through the *other* center only
    token = (await client.post(f"{API}/education/centers/{other_cid}/students/{sid}/guardian-invites", headers=other_owner_h)).json()["token"]
    gid, gh = await make_user("Scoped parent")
    link = (await client.post(f"{API}/parent/invites/{token}/accept", json={}, headers=gh)).json()["link_id"]
    await client.post(f"{API}/education/centers/{other_cid}/guardian-links/{link}/confirm", headers=other_owner_h)
    await take_test(client, cid, owner_h, sid, sh)  # happens in the FIRST center
    assert not any(n["type"].startswith("parent_") for n in (await client.get(f"{API}/notifications", headers=gh)).json()["items"])

    # Starter plan: no parent notifications at all
    cid2, owner2_h, admin2_h, sid2, sh2 = await setup_child(client, "Gated")
    gid2, gh2 = await active_guardian(client, sh2, "Gated parent")
    await set_plan(client, admin2_h, cid2, "starter")
    await take_test(client, cid2, owner2_h, sid2, sh2)
    assert not any(n["type"].startswith("parent_") for n in (await client.get(f"{API}/notifications", headers=gh2)).json()["items"])
    assert await deliveries(gid2) == []


@pytest.mark.asyncio
async def test_exam_scheduled_reminder_and_announcement_events(client):
    cid, owner_h, _, sid, sh = await setup_child(client, "Eventful")
    gid, gh = await active_guardian(client, sh, "Event parent", language="ru")
    ct = await make_test(client, cid, owner_h)
    exam = (await client.post(f"{API}/education/centers/{cid}/exams", json={"center_test_id": ct, "title": "Live", "start_at": _iso(60), "end_at": _iso(120)}, headers=owner_h)).json()
    assert (await client.post(f"{API}/education/centers/{cid}/announcements", json={"title": "Private details here", "body": "secret body"}, headers=owner_h)).status_code == 201
    out = Outbox()
    await run_worker(out)
    joined = "\n".join(t for _, t in out.sent)
    assert "пробный экзамен" in joined and "новое объявление" in joined
    assert "Private details" not in joined and "secret body" not in joined  # announcement content never leaves the portal
    assert {n["type"] for n in (await client.get(f"{API}/notifications", headers=gh)).json()["items"]} >= {"parent_exam_scheduled", "parent_announcement"}
    # reminder fires from housekeeping, once
    from app.models.education import CenterExam
    from app.services.exams import housekeeping

    async with AsyncSessionLocal() as db:
        await db.execute(update(CenterExam).where(CenterExam.id == exam["id"]).values(start_at=utcnow() + timedelta(minutes=10), end_at=utcnow() + timedelta(minutes=70)))
        await db.commit()
        await housekeeping(db)
        await housekeeping(db)
    assert [d.event for d in await deliveries(gid)].count("exam_reminder") == 1


# ------------------------------------------------------------ queue behaviour
@pytest.mark.asyncio
async def test_queue_is_idempotent_retries_with_backoff_and_gives_up(client):
    cid, owner_h, _, sid, sh = await setup_child(client, "Retry")
    gid, gh = await active_guardian(client, sh, "Retry parent")
    async with AsyncSessionLocal() as db:
        n = await pn.emit(db, "announcement", sid, center_id=cid, object_id="same-object", params={})
        await pn.emit(db, "announcement", sid, center_id=cid, object_id="same-object", params={})  # same event again
        await db.commit()
    assert [d.dedupe_key for d in await deliveries(gid)].count(f"announcement:{gid}:{sid}:same-object") == 1

    now = utcnow()
    flaky = Outbox(RuntimeError("network down"))
    assert (await run_worker(flaky, now))["retry"] == 1
    d = (await deliveries(gid))[0]
    assert d.status == "queued" and d.attempts == 1 and d.last_error == "network down"
    assert as_aware(d.next_attempt_at) >= now + timedelta(seconds=55)  # backed off ~1 minute
    assert (await run_worker(flaky, now))["sent"] == 0  # not due yet
    ok = await run_worker(flaky, now + timedelta(minutes=2))
    assert ok["sent"] == 1 and (await deliveries(gid))[0].status == "sent"

    # five failures in a row: gives up and says so
    async with AsyncSessionLocal() as db:
        await pn.emit(db, "announcement", sid, center_id=cid, object_id="doomed", params={})
        await db.commit()
    t = now + timedelta(hours=1)
    always = Outbox(*[RuntimeError("boom")] * 6)
    outcomes = []
    for _ in range(5):  # each pass is later than the previous backoff
        stats = await run_worker(always, t)
        outcomes.append("retry" if stats["retry"] else "failed" if stats["failed"] else "none")
        t += timedelta(hours=3)
    assert outcomes == ["retry", "retry", "retry", "retry", "failed"]
    last = [x for x in await deliveries(gid) if x.dedupe_key.endswith("doomed")][0]
    assert last.status == "failed" and last.attempts == 5 and last.last_error.startswith("gave up")


@pytest.mark.asyncio
async def test_blocked_bot_switches_telegram_off_and_tells_the_guardian(client):
    cid, owner_h, admin_h, sid, sh = await setup_child(client, "Blocked")
    gid, gh = await active_guardian(client, sh, "Blocked parent")
    async with AsyncSessionLocal() as db:
        await pn.emit(db, "announcement", sid, center_id=cid, object_id="x1", params={})
        await db.commit()
    stats = await run_worker(Outbox(pn.PermanentDeliveryError("Forbidden: bot was blocked by the user")))
    assert stats["failed"] == 1
    p = (await client.get(f"{API}/parent/preferences", headers=gh)).json()
    assert p["telegram_enabled"] is False and p["telegram_problem"] is True
    assert "parent_telegram_off" in [n["type"] for n in (await client.get(f"{API}/notifications", headers=gh)).json()["items"]]
    # failed deliveries are visible to the Super Admin
    rep = (await client.get(f"{API}/admin/education/parent-deliveries", headers=admin_h)).json()
    assert rep["counts"].get("failed", 0) >= 1 and any(r["status"] == "failed" and r["last_error"].startswith("permanent") for r in rep["problems"])
    assert (await client.get(f"{API}/admin/education/parent-deliveries", headers=owner_h)).status_code == 403


@pytest.mark.asyncio
async def test_opt_out_stops_queued_messages_and_works_from_the_bot(client):
    cid, owner_h, _, sid, sh = await setup_child(client, "Optout")
    gid, gh = await active_guardian(client, sh, "Optout parent")
    async with AsyncSessionLocal() as db:
        await pn.emit(db, "announcement", sid, center_id=cid, object_id="q1", params={})
        await db.commit()
    out = Outbox()
    # switching it off in the portal drops what is waiting
    await client.put(f"{API}/parent/preferences", json={"telegram_enabled": False}, headers=gh)
    assert (await run_worker(out))["sent"] == 0 and out.sent == []
    assert (await deliveries(gid))[0].status == "skipped"
    # portal feed keeps working
    assert any(n["type"] == "parent_announcement" for n in (await client.get(f"{API}/notifications", headers=gh)).json()["items"])
    # turn on, queue, then /parent_off from the chat
    await client.put(f"{API}/parent/preferences", json={"telegram_enabled": True}, headers=gh)
    async with AsyncSessionLocal() as db:
        await pn.emit(db, "announcement", sid, center_id=cid, object_id="q2", params={})
        await db.commit()
        assert await pn.opt_out_by_chat(db, f"tg-{gid}") is True
        assert await pn.opt_out_by_chat(db, "tg-unknown") is False
    assert (await client.get(f"{API}/parent/preferences", headers=gh)).json()["telegram_enabled"] is False
    assert (await run_worker(out))["sent"] == 0


@pytest.mark.asyncio
async def test_hourly_cap_not_configured_stale_and_retry_after(client):
    cid, owner_h, _, sid, sh = await setup_child(client, "Limits")
    gid, gh = await active_guardian(client, sh, "Limits parent")
    async with AsyncSessionLocal() as db:
        for i in range(pn.HOURLY_CAP + 3):
            await pn.emit(db, "announcement", sid, center_id=cid, object_id=f"cap{i}", params={})
        await db.commit()
    out = Outbox()
    now = utcnow()
    total = {"sent": 0, "deferred": 0}
    for _ in range(3):  # BATCH is 50, so one pass handles them all
        s = await run_worker(out, now)
        total["sent"] += s["sent"]; total["deferred"] += s["deferred"]
    assert total["sent"] == pn.HOURLY_CAP and total["deferred"] >= 3  # the rest wait, without burning attempts
    assert all(d.attempts == 0 for d in await deliveries(gid))
    # no bot token configured: stays queued, no attempt used
    async with AsyncSessionLocal() as db:
        await db.execute(update(GuardianDelivery).where(GuardianDelivery.guardian_id == gid).values(status="skipped"))
        await pn.emit(db, "announcement", sid, center_id=cid, object_id="nobot", params={})
        await db.commit()
    s = await run_worker(Outbox(pn.NotConfigured()), now + timedelta(hours=3))
    assert s["deferred"] == 1
    d = [x for x in await deliveries(gid) if x.dedupe_key.endswith("nobot")][0]
    assert d.status == "queued" and d.attempts == 0
    # Telegram's own flood control is honoured without counting as a failure
    s = await run_worker(Outbox(pn.RetryAfter(30)), now + timedelta(hours=3, minutes=20))
    d = [x for x in await deliveries(gid) if x.dedupe_key.endswith("nobot")][0]
    assert s["deferred"] == 1 and d.attempts == 0 and "retry after 30s" in d.last_error
    # anything older than a day is dropped instead of arriving as stale news
    s = await run_worker(Outbox(), now + timedelta(days=2))
    assert s["skipped"] >= 1


# ------------------------------------------------------------ reports
@pytest.mark.asyncio
async def test_report_uses_measured_data_only_and_weekly_job_is_opt_in_and_idempotent(client):
    cid, owner_h, _, sid, sh = await setup_child(client, "Report")
    gid, gh = await active_guardian(client, sh, "Report parent", telegram=False)
    empty = (await client.get(f"{API}/parent/reports", headers=gh)).json()[0]
    assert empty["tests_completed"] == 0 and empty["average_percentage"] is None and empty["change"] is None and empty["by_subject"] == []

    await take_test(client, cid, owner_h, sid, sh, title="Algebra", answer="B", subject="Math")
    await take_test(client, cid, owner_h, sid, sh, title="Secret", show_results=False, answer="B", subject="Math")
    rep = (await client.get(f"{API}/parent/reports?days=7", headers=gh)).json()[0]
    assert rep["tests_completed"] == 2 and rep["hidden_results"] == 1 and rep["active_days"] == 1
    assert rep["average_percentage"] is not None and rep["previous_average"] is None and rep["change"] is None  # no comparison without data
    assert [s["subject"] for s in rep["by_subject"]] == ["Math"] and rep["by_subject"][0]["tests"] == 1  # hidden score excluded
    assert (await client.get(f"{API}/parent/reports?days=3", headers=gh)).status_code == 422

    # weekly job: nothing by default
    async with AsyncSessionLocal() as db:
        assert await pn.send_weekly_reports(db) == 0
    await client.put(f"{API}/parent/preferences", json={"weekly_report": "weekly"}, headers=gh)
    async with AsyncSessionLocal() as db:
        assert await pn.send_weekly_reports(db) == 1
        assert await pn.send_weekly_reports(db) == 0  # same week: once
    items = (await client.get(f"{API}/notifications", headers=gh)).json()["items"]
    assert [n["type"] for n in items].count("parent_weekly_report") == 1
    assert next(n for n in items if n["type"] == "parent_weekly_report")["action_url"] == "/parent/reports"
    # next week it is due again; monthly guardians only get the first run of a month
    async with AsyncSessionLocal() as db:
        assert await pn.send_weekly_reports(db, utcnow() + timedelta(days=7)) == 1
    await client.put(f"{API}/parent/preferences", json={"weekly_report": "monthly"}, headers=gh)
    async with AsyncSessionLocal() as db:
        from datetime import datetime, timezone

        assert await pn.send_weekly_reports(db, datetime(2027, 3, 18, 4, 0, tzinfo=timezone.utc)) == 0  # not the first week
        assert await pn.send_weekly_reports(db, datetime(2027, 3, 4, 4, 0, tzinfo=timezone.utc)) == 1


@pytest.mark.asyncio
async def test_report_change_and_weak_subjects_when_both_periods_have_data(client):
    cid, owner_h, _, sid, sh = await setup_child(client, "Trend")
    gid, gh = await active_guardian(client, sh, "Trend parent", telegram=False)
    await take_test(client, cid, owner_h, sid, sh, title="Old", answer="B", subject="Physics")  # 33.3%
    from app.models.education import CenterAttempt

    async with AsyncSessionLocal() as db:  # move it into the previous week
        await db.execute(update(CenterAttempt).where(CenterAttempt.user_id == sid).values(submitted_at=utcnow() - timedelta(days=9)))
        await db.commit()
    await take_test(client, cid, owner_h, sid, sh, title="New", answer="B", subject="Physics")
    rep = (await client.get(f"{API}/parent/reports", headers=gh)).json()[0]
    assert rep["previous_average"] is not None and rep["average_percentage"] is not None
    assert rep["change"] == round(rep["average_percentage"] - rep["previous_average"], 1)
    assert rep["needs_attention"] == ["Physics"]  # measured average below 60 %


def test_telegram_text_languages_and_privacy():
    sid = "child-1"
    p = {"child": "Ali", "center": "C", "title": "T", "subject": "Math", "date": "01.01.2027", "percentage": 91.0}
    for lang, marker in (("uz", "Ta'lim hisoboti"), ("en", "Education report"), ("ru", "Отчёт об обучении")):
        for event in pn._BODY:
            text = pn.render_telegram(event, {**p, "time": "10:00", "period": "2027-W01"}, lang, False, sid)
            assert marker in text and "/parent_off" in text and "91" not in text, (lang, event)
    assert "91.0%" in pn.render_telegram("result_published", p, "en", True, sid)
    assert "91" not in pn.render_telegram("test_completed", p, "en", True, sid)  # only released results carry a score
    assert pn.render_telegram("weekly_report", {"period": "2027-W01"}, "en", True, sid).count("/parent/reports") == 1
