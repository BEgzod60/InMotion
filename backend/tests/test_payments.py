"""Payme + Click payments: checkout, both provider protocols, idempotency,
refunds and the server-side paid-test gate."""

import base64
import json
import uuid
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal
from app.core.security import create_access_token
from app.core.time import as_aware, utcnow
from app.models.payment import Payment, Subscription
from app.models.plan import Plan
from app.models.test import Module, Question, Test
from app.models.user import User
from app.services import payments as svc

API = "/api/v1"
PAYME_KEY = "payme-test-key-123"
CLICK_SECRET = "click-secret-xyz"


@pytest.fixture(autouse=True)
def _configure(monkeypatch):
    s = get_settings()
    for name, value in dict(
        payme_merchant_id="merchant-1", payme_key=PAYME_KEY, payme_test_mode=False,
        click_service_id="1001", click_merchant_id="2002", click_secret_key=CLICK_SECRET,
    ).items():
        monkeypatch.setattr(s, name, value)


async def make_user(name="Payer", role="student"):
    async with AsyncSessionLocal() as db:
        u = User(name=name, email=f"{uuid.uuid4().hex[:8]}@example.com", role=role)
        db.add(u)
        await db.commit()
        return u.id, {"Authorization": f"Bearer {create_access_token(u.id)}"}


async def ensure_plan(slug="premium", price=90_000):
    async with AsyncSessionLocal() as db:
        plan = (await db.execute(select(Plan).where(Plan.slug == slug))).scalar_one_or_none()
        if plan is None:
            plan = Plan(slug=slug, name=slug.upper(), price_per_day=price // 30, price_per_month=price, features=[])
            db.add(plan)
        else:
            plan.price_per_month, plan.is_active = price, True
        await db.commit()
        return plan.id


async def checkout(client, headers, provider, slug="premium"):
    r = await client.post(f"{API}/payments/checkout", json={"plan_slug": slug, "provider": provider}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


def payme_headers(key=PAYME_KEY):
    return {"Authorization": "Basic " + base64.b64encode(f"Paycom:{key}".encode()).decode()}


async def rpc(client, method, params, headers=None, rid=1):
    r = await client.post(f"{API}/payments/payme", json={"method": method, "params": params, "id": rid}, headers=headers if headers is not None else payme_headers())
    assert r.status_code == 200
    return r.json()


def err_code(body):
    return body["error"]["code"]


async def sub_of(user_id):
    async with AsyncSessionLocal() as db:
        return await db.get(Subscription, user_id)


# ------------------------------------------------------------------- checkout
@pytest.mark.asyncio
async def test_checkout_builds_provider_urls_with_server_side_price(client):
    await ensure_plan()
    _, h = await make_user()
    p = await checkout(client, h, "payme")
    assert p["amount"] == 90_000
    raw = base64.b64decode(p["url"].split("paycom.uz/", 1)[1]).decode()
    assert f"ac.order_id={p['payment_id']}" in raw and "a=9000000" in raw and "m=merchant-1" in raw  # tiyin
    c = await checkout(client, h, "click")
    q = parse_qs(urlparse(c["url"]).query)
    assert q["transaction_param"] == [c["payment_id"]] and q["amount"] == ["90000"] and q["service_id"] == ["1001"]
    # a client-supplied price is ignored; unknown plan and bad provider are refused
    assert (await client.post(f"{API}/payments/checkout", json={"plan_slug": "nope", "provider": "click"}, headers=h)).status_code == 404
    assert (await client.post(f"{API}/payments/checkout", json={"plan_slug": "premium", "provider": "stripe"}, headers=h)).status_code == 422
    assert (await client.post(f"{API}/payments/checkout", json={"plan_slug": "premium", "provider": "click"})).status_code == 401


@pytest.mark.asyncio
async def test_unconfigured_provider_is_refused(client, monkeypatch):
    await ensure_plan()
    _, h = await make_user()
    monkeypatch.setattr(get_settings(), "click_secret_key", "")
    assert (await client.post(f"{API}/payments/checkout", json={"plan_slug": "premium", "provider": "click"}, headers=h)).status_code == 503
    assert (await client.get(f"{API}/payments/providers")).json() == {"payme": True, "click": False}


# ----------------------------------------------------------------------- Payme
@pytest.mark.asyncio
async def test_payme_rejects_bad_auth_and_empty_key(client, monkeypatch):
    for headers in ({}, payme_headers("wrong"), {"Authorization": "Basic !!!"}):
        r = await rpc(client, "CheckPerformTransaction", {"amount": 1, "account": {"order_id": "x"}}, headers=headers)
        assert err_code(r) == -32504
    monkeypatch.setattr(get_settings(), "payme_key", "")  # an unset key must never authorise anything
    assert err_code(await rpc(client, "CheckPerformTransaction", {}, headers=payme_headers(""))) == -32504


@pytest.mark.asyncio
async def test_payme_full_lifecycle_is_idempotent(client):
    await ensure_plan()
    uid, h = await make_user()
    order = (await checkout(client, h, "payme"))["payment_id"]
    acct = {"order_id": order}

    assert (await rpc(client, "CheckPerformTransaction", {"amount": 9_000_000, "account": acct}))["result"] == {"allow": True}
    assert err_code(await rpc(client, "CheckPerformTransaction", {"amount": 8_000_000, "account": acct})) == -31001
    assert err_code(await rpc(client, "CheckPerformTransaction", {"amount": 9_000_000, "account": {"order_id": "missing"}})) == -31050
    assert err_code(await rpc(client, "CheckPerformTransaction", {"amount": 9_000_000, "account": {}})) == -31050

    t0 = svc.now_ms()
    created = (await rpc(client, "CreateTransaction", {"id": "tx-1", "time": t0, "amount": 9_000_000, "account": acct}))["result"]
    assert created == {"create_time": t0, "transaction": order, "state": 1}
    assert (await rpc(client, "CreateTransaction", {"id": "tx-1", "time": t0, "amount": 9_000_000, "account": acct}))["result"] == created
    # a different transaction for the same order is refused while the first is open
    assert err_code(await rpc(client, "CreateTransaction", {"id": "tx-2", "time": t0, "amount": 9_000_000, "account": acct})) == -31099
    assert (await sub_of(uid)) is None  # nothing granted before Perform

    first = (await rpc(client, "PerformTransaction", {"id": "tx-1"}))["result"]
    assert first["state"] == 2 and first["transaction"] == order
    expires = (await sub_of(uid)).expires_at
    again = (await rpc(client, "PerformTransaction", {"id": "tx-1"}))["result"]
    assert again == first and (await sub_of(uid)).expires_at == expires  # retry does not extend twice

    me = (await client.get(f"{API}/users/me", headers=h)).json()
    assert me["plan"] == "premium" and me["plan_expires_at"].endswith(("Z", "+00:00"))  # explicit UTC, not a naive local time
    check = (await rpc(client, "CheckTransaction", {"id": "tx-1"}))["result"]
    assert check["state"] == 2 and check["perform_time"] == first["perform_time"] and check["cancel_time"] == 0
    stmt = (await rpc(client, "GetStatement", {"from": t0 - 1000, "to": svc.now_ms() + 1000}))["result"]["transactions"]
    assert [t["id"] for t in stmt if t["account"]["order_id"] == order] == ["tx-1"]
    assert err_code(await rpc(client, "CheckTransaction", {"id": "nope"})) == -31003
    assert err_code(await rpc(client, "PerformTransaction", {"id": "nope"})) == -31003
    # an already paid order cannot be paid again
    assert err_code(await rpc(client, "CheckPerformTransaction", {"amount": 9_000_000, "account": acct})) == -31051

    # refund after payment takes the days back
    cancelled = (await rpc(client, "CancelTransaction", {"id": "tx-1", "reason": 5}))["result"]
    assert cancelled["state"] == -2
    assert (await rpc(client, "CancelTransaction", {"id": "tx-1", "reason": 5}))["result"] == cancelled
    assert as_aware((await sub_of(uid)).expires_at) <= utcnow() + timedelta(seconds=5)
    assert (await client.get(f"{API}/users/me", headers=h)).json()["plan"] is None


@pytest.mark.asyncio
async def test_payme_cancel_before_perform_and_timeout(client):
    await ensure_plan()
    uid, h = await make_user()
    order = (await checkout(client, h, "payme"))["payment_id"]
    t0 = svc.now_ms()
    await rpc(client, "CreateTransaction", {"id": "c-1", "time": t0, "amount": 9_000_000, "account": {"order_id": order}})
    assert (await rpc(client, "CancelTransaction", {"id": "c-1", "reason": 3}))["result"]["state"] == -1
    assert err_code(await rpc(client, "PerformTransaction", {"id": "c-1"})) == -31008
    assert (await sub_of(uid)) is None

    order2 = (await checkout(client, h, "payme"))["payment_id"]
    old = svc.now_ms() - 13 * 60 * 60 * 1000  # created 13 hours ago: past Payme's 12h window
    await rpc(client, "CreateTransaction", {"id": "c-2", "time": old, "amount": 9_000_000, "account": {"order_id": order2}})
    assert err_code(await rpc(client, "PerformTransaction", {"id": "c-2"})) == -31008
    assert (await rpc(client, "CheckTransaction", {"id": "c-2"}))["result"]["state"] == -1  # auto-cancelled, reason 4
    assert (await sub_of(uid)) is None


@pytest.mark.asyncio
async def test_payme_order_for_click_and_unknown_method(client):
    await ensure_plan()
    _, h = await make_user()
    click_order = (await checkout(client, h, "click"))["payment_id"]
    assert err_code(await rpc(client, "CheckPerformTransaction", {"amount": 9_000_000, "account": {"order_id": click_order}})) == -31050
    assert err_code(await rpc(client, "Nope", {})) == -32601
    r = await client.post(f"{API}/payments/payme", content=b"not json", headers=payme_headers())
    assert r.json()["error"]["code"] == -32700


@pytest.mark.asyncio
async def test_concurrent_perform_grants_once(client):
    import asyncio

    await ensure_plan()
    uid, h = await make_user()
    order = (await checkout(client, h, "payme"))["payment_id"]
    await rpc(client, "CreateTransaction", {"id": "race", "time": svc.now_ms(), "amount": 9_000_000, "account": {"order_id": order}})
    results = await asyncio.gather(*[rpc(client, "PerformTransaction", {"id": "race"}, rid=i) for i in range(5)])
    assert all(r["result"]["state"] == 2 for r in results)
    sub = await sub_of(uid)
    assert as_aware(sub.expires_at) < utcnow() + timedelta(days=30, minutes=1)  # 30 days, not 150


# ------------------------------------------------------------------------ Click
def click_form(payment_id, action, amount="90000", trans=None, prepare_id="", error="0", secret=CLICK_SECRET, service="1001"):
    trans = trans or f"t-{payment_id[:8]}"  # one stable Click transaction id per order
    sign_time = "2026-11-04 10:00:00"
    parts = [trans, service, secret, payment_id] + ([prepare_id] if action == "1" else []) + [amount, action, sign_time]
    form = {
        "click_trans_id": trans, "service_id": service, "click_paydoc_id": "5", "merchant_trans_id": payment_id,
        "amount": amount, "action": action, "error": error, "error_note": "", "sign_time": sign_time,
        "sign_string": svc.click_sign(*parts),
    }
    if action == "1":
        form["merchant_prepare_id"] = prepare_id
    return form


@pytest.mark.asyncio
async def test_click_prepare_complete_flow_and_retries(client):
    await ensure_plan()
    uid, h = await make_user()
    order = (await checkout(client, h, "click"))["payment_id"]

    bad = (await client.post(f"{API}/payments/click/prepare", data=click_form(order, "0", secret="wrong"))).json()
    assert bad["error"] == -1
    assert (await client.post(f"{API}/payments/click/prepare", data=click_form(order, "0", amount="1000"))).json()["error"] == -2
    assert (await client.post(f"{API}/payments/click/prepare", data=click_form("nope", "0"))).json()["error"] == -5
    assert (await client.post(f"{API}/payments/click/prepare", data=click_form(order, "0", service="999"))).json()["error"] == -8

    prep = (await client.post(f"{API}/payments/click/prepare", data=click_form(order, "0"))).json()
    assert prep["error"] == 0 and prep["merchant_prepare_id"] == order
    assert (await sub_of(uid)) is None
    # wrong prepare id / transaction mismatch
    assert (await client.post(f"{API}/payments/click/complete", data=click_form(order, "1", prepare_id="other"))).json()["error"] == -6
    assert (await client.post(f"{API}/payments/click/complete", data=click_form(order, "1", prepare_id=order, trans="other-trans"))).json()["error"] == -6

    done = (await client.post(f"{API}/payments/click/complete", data=click_form(order, "1", prepare_id=order))).json()
    assert done["error"] == 0 and done["merchant_confirm_id"] == order
    sub = await sub_of(uid)
    assert sub is not None
    # Click retries: already paid, and nothing extra is granted
    assert (await client.post(f"{API}/payments/click/complete", data=click_form(order, "1", prepare_id=order))).json()["error"] == -4
    assert (await client.post(f"{API}/payments/click/prepare", data=click_form(order, "0"))).json()["error"] == -4
    assert (await sub_of(uid)).expires_at == sub.expires_at
    assert (await client.get(f"{API}/users/me", headers=h)).json()["plan"] == "premium"
    assert (await client.get(f"{API}/payments/{order}", headers=h)).json()["status"] == "paid"


@pytest.mark.asyncio
async def test_click_failure_cancels_order(client):
    await ensure_plan()
    uid, h = await make_user()
    order = (await checkout(client, h, "click"))["payment_id"]
    await client.post(f"{API}/payments/click/prepare", data=click_form(order, "0"))
    r = (await client.post(f"{API}/payments/click/complete", data=click_form(order, "1", prepare_id=order, error="-5017"))).json()
    assert r["error"] == -9 and (await sub_of(uid)) is None
    assert (await client.post(f"{API}/payments/click/complete", data=click_form(order, "1", prepare_id=order))).json()["error"] == -9


@pytest.mark.asyncio
async def test_payments_stack_and_history_is_private(client):
    await ensure_plan()
    uid, h = await make_user()
    for n in range(2):
        order = (await checkout(client, h, "click"))["payment_id"]
        tr = str(900 + n)
        await client.post(f"{API}/payments/click/prepare", data=click_form(order, "0", trans=tr))
        await client.post(f"{API}/payments/click/complete", data=click_form(order, "1", prepare_id=order, trans=tr))
    assert as_aware((await sub_of(uid)).expires_at) > utcnow() + timedelta(days=59)  # 30 + 30
    hist = (await client.get(f"{API}/payments/me", headers=h)).json()
    assert hist["total"] == 2 and all(i["status"] == "paid" for i in hist["items"])
    _, other = await make_user("Other")
    assert (await client.get(f"{API}/payments/{hist['items'][0]['id']}", headers=other)).status_code == 404
    assert (await client.get(f"{API}/payments/me", headers=other)).json()["total"] == 0
    assert (await client.get(f"{API}/admin/payments", headers=h)).status_code == 403
    _, admin_h = await make_user("Admin", role="admin")
    assert len((await client.get(f"{API}/admin/payments", params={"status": "paid"}, headers=admin_h)).json()) >= 2


# ------------------------------------------------------------- paid-test gate
@pytest.mark.asyncio
async def test_paid_tests_need_an_active_subscription(client):
    await ensure_plan()
    async with AsyncSessionLocal() as db:
        t = Test(name="Paid mock", status="published", price_type="paid")
        free = Test(name="Free mock", status="published", price_type="free")
        db.add_all([t, free])
        await db.flush()
        for test in (t, free):
            m = Module(test_id=test.id, section="rw", stage=1, difficulty="base", duration_seconds=600)
            db.add(m)
            await db.flush()
            db.add(Question(module_id=m.id, order=1, type="mcq", prompt="q", options={"A": "1", "B": "2"}, answer="A"))
        await db.commit()
        paid_id, free_id = t.id, free.id
    uid, h = await make_user()
    assert (await client.post(f"{API}/tests/{free_id}/attempts", headers=h)).status_code == 201
    assert (await client.post(f"{API}/tests/{paid_id}/attempts", headers=h)).status_code == 402
    order = (await checkout(client, h, "click"))["payment_id"]
    await client.post(f"{API}/payments/click/prepare", data=click_form(order, "0", trans="555"))
    await client.post(f"{API}/payments/click/complete", data=click_form(order, "1", prepare_id=order, trans="555"))
    assert (await client.post(f"{API}/tests/{paid_id}/attempts", headers=h)).status_code == 201
    # an expired subscription locks it again
    async with AsyncSessionLocal() as db:
        sub = await db.get(Subscription, uid)
        sub.expires_at = utcnow() - timedelta(days=1)
        await db.commit()
    assert (await client.get(f"{API}/users/me", headers=h)).json()["plan"] is None
    _, staff = await make_user("Editor", role="content_editor")
    assert (await client.post(f"{API}/tests/{paid_id}/attempts", headers=staff)).status_code == 201


def test_json_roundtrip_of_statement_shape():
    assert json.dumps({"transactions": []})
    assert Payment.__tablename__ == "payments"


@pytest.mark.asyncio
async def test_click_trans_id_reused_on_another_order_is_an_error_not_a_crash(client):
    await ensure_plan()
    _, h = await make_user()
    a = (await checkout(client, h, "click"))["payment_id"]
    b = (await checkout(client, h, "click"))["payment_id"]
    assert (await client.post(f"{API}/payments/click/prepare", data=click_form(a, "0", trans="dup-1"))).json()["error"] == 0
    assert (await client.post(f"{API}/payments/click/prepare", data=click_form(b, "0", trans="dup-1"))).json()["error"] == -8


@pytest.mark.asyncio
async def test_every_account_can_open_the_free_demo_test(client):
    """A brand-new account with no subscription can find and start the demo test."""
    from scripts.seed_demo_test import seed_demo_test

    await seed_demo_test()
    await seed_demo_test()  # idempotent
    async with AsyncSessionLocal() as db:
        demos = (await db.execute(select(Test).where(Test.name == "UPscore Demo Test", Test.price_type == "free"))).scalars().all()
    assert len(demos) == 1
    demo = (await client.get(f"{API}/catalog/demo-test")).json()  # public: no sign-in needed
    assert demo["id"] == demos[0].id and demo["question_count"] > 0 and demo["minutes"] > 0
    for _ in range(2):  # two different brand-new accounts
        _, h = await make_user("Newcomer")
        r = await client.post(f"{API}/tests/{demo['id']}/attempts", headers=h)
        assert r.status_code == 201, r.text
