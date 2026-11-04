"""Subscription state and the provider-independent half of payments.

A payment is "performed" exactly once: callers claim the transition with a
conditional UPDATE (`WHERE state = 1`) and only the request that wins grants
the subscription, so a provider that retries a webhook can never extend a
subscription twice.
"""

import base64
import hashlib
import hmac
from datetime import timedelta
from typing import Optional
from urllib.parse import urlencode

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.time import as_aware, tashkent_text, utcnow
from app.models.payment import Payment, Subscription
from app.services.notifications import notify

PLAN_DAYS = 30
PAID_PLANS = ("pro", "premium")


def providers_enabled() -> dict[str, bool]:
    s = get_settings()
    return {
        "payme": bool(s.payme_merchant_id and (s.payme_test_key if s.payme_test_mode else s.payme_key)),
        "click": bool(s.click_service_id and s.click_merchant_id and s.click_secret_key),
    }


def now_ms() -> int:
    return int(utcnow().timestamp() * 1000)


def safe_equal(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode(), b.encode())


async def active_subscription(db: AsyncSession, user_id: str) -> Optional[Subscription]:
    sub = await db.get(Subscription, user_id)
    if sub is not None and as_aware(sub.expires_at) > utcnow():
        return sub
    return None


def plan_key(slug: str) -> str:
    """The UI knows two paid plans; anything else an admin invents counts as pro."""
    return slug if slug in PAID_PLANS else "pro"


async def grant(db: AsyncSession, payment: Payment) -> None:
    """Extends (or starts) the subscription. Does not commit."""
    now = utcnow()
    sub = await db.get(Subscription, payment.user_id)
    start = max(now, as_aware(sub.expires_at)) if sub else now
    expires = start + timedelta(days=payment.days)
    if sub is None:
        db.add(Subscription(user_id=payment.user_id, plan_slug=payment.plan_slug, expires_at=expires))
    else:
        sub.plan_slug, sub.expires_at = payment.plan_slug, expires
    notify(
        db, payment.user_id, "payment_success", f"{payment.plan_name} obunasi faollashdi",
        f"To'lov qabul qilindi. Obuna {tashkent_text(expires)[:10]} gacha amal qiladi.",
        related_type="payment", related_id=payment.id, action_url="/app/payments",
        params={"plan": payment.plan_name, "date": tashkent_text(expires)[:10]},
    )


async def revoke(db: AsyncSession, payment: Payment) -> None:
    """Takes the paid days back after a refund. Does not commit."""
    sub = await db.get(Subscription, payment.user_id)
    if sub is not None:
        sub.expires_at = as_aware(sub.expires_at) - timedelta(days=payment.days)
    notify(
        db, payment.user_id, "payment_refunded", "To'lov qaytarildi",
        f"{payment.plan_name} obunasi uchun to'lov qaytarildi.",
        related_type="payment", related_id=payment.id, action_url="/app/payments",
        params={"plan": payment.plan_name},
    )


async def claim_performed(db: AsyncSession, payment_id: str, **extra) -> bool:
    """state 1 -> 2 exactly once. True only for the request that did it."""
    result = await db.execute(
        update(Payment)
        .where(Payment.id == payment_id, Payment.state == 1)
        .values(state=2, status="paid", paid_at=utcnow(), **extra)
    )
    return result.rowcount == 1


async def get_payment(db: AsyncSession, payment_id: Optional[str]) -> Optional[Payment]:
    if not payment_id or len(payment_id) > 64:
        return None
    return (await db.execute(select(Payment).where(Payment.id == payment_id))).scalar_one_or_none()


# ------------------------------------------------------------------ checkout URLs
def checkout_url(payment: Payment, return_url: str) -> str:
    s = get_settings()
    if payment.provider == "payme":
        # https://developer.help.paycom.uz/initsializatsiya-platezhey/otpravka-cheka-po-get-zaprosu
        raw = f"m={s.payme_merchant_id};ac.order_id={payment.id};a={payment.amount * 100};l=uz;c={return_url}"
        host = "https://test.paycom.uz" if s.payme_test_mode else "https://checkout.paycom.uz"
        return f"{host}/{base64.b64encode(raw.encode()).decode()}"
    query = urlencode(
        {
            "service_id": s.click_service_id,
            "merchant_id": s.click_merchant_id,
            "amount": payment.amount,
            "transaction_param": payment.id,
            "return_url": return_url,
        }
    )
    return f"https://my.click.uz/services/pay?{query}"


def click_sign(*parts: str) -> str:
    return hashlib.md5("".join(parts).encode()).hexdigest()
