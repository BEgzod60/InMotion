"""Student side of payments: create a checkout, see history and subscription.
(The provider webhooks live in payme.py and click.py.)"""

from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import func, select

from app.api.deps import AdminOnly, CurrentUser, DbSession
from app.core.config import get_settings
from app.models.payment import Payment
from app.models.plan import Plan
from app.models.user import User
from app.schemas.payment import (
    AdminPaymentOut,
    CheckoutIn,
    CheckoutOut,
    PaymentOut,
    PaymentPage,
    ProvidersOut,
)
from app.services import demo as demo_service
from app.services import payments as svc
from app.services.rate_limit import enforce_rate_limit

router = APIRouter(tags=["payments"])


@router.get("/payments/providers", response_model=ProvidersOut)
async def providers() -> ProvidersOut:
    """Which payment methods are switched on (keys configured)."""
    return ProvidersOut(**svc.providers_enabled())


@router.post("/payments/checkout", response_model=CheckoutOut, status_code=status.HTTP_201_CREATED)
async def checkout(body: CheckoutIn, request: Request, user: CurrentUser, db: DbSession) -> CheckoutOut:
    await demo_service.forbid_demo(db, user)
    await enforce_rate_limit(request, "pay_checkout", limit=10, window_seconds=300, key=user.id)
    if not svc.providers_enabled()[body.provider]:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Bu to'lov usuli hozircha ulanmagan")
    plan = (await db.execute(select(Plan).where(Plan.slug == body.plan_slug, Plan.is_active.is_(True)))).scalar_one_or_none()
    if plan is None or plan.price_per_month <= 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tarif topilmadi")
    # The price is read from the database here, never from the client.
    payment = Payment(
        user_id=user.id, plan_id=plan.id, plan_slug=plan.slug, plan_name=plan.name,
        days=svc.PLAN_DAYS, amount=plan.price_per_month, provider=body.provider,
    )
    db.add(payment)
    await db.flush()
    return_url = f"{get_settings().frontend_origin}/app/payments?payment={payment.id}"
    url = svc.checkout_url(payment, return_url)
    await db.commit()
    return CheckoutOut(payment_id=payment.id, url=url, amount=payment.amount)


@router.get("/payments/me", response_model=PaymentPage)
async def my_payments(
    user: CurrentUser, db: DbSession, limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0)
) -> PaymentPage:
    where = [Payment.user_id == user.id, Payment.state != 0]  # never-started checkouts are noise
    total = (await db.execute(select(func.count(Payment.id)).where(*where))).scalar_one()
    rows = (
        await db.execute(select(Payment).where(*where).order_by(Payment.created_at.desc()).offset(offset).limit(limit))
    ).scalars().all()
    return PaymentPage(total=total, limit=limit, offset=offset, items=[PaymentOut.model_validate(r, from_attributes=True) for r in rows])


@router.get("/payments/{payment_id}", response_model=PaymentOut)
async def payment_status(payment_id: str, user: CurrentUser, db: DbSession) -> Payment:
    """Polled by the page the provider sends the user back to."""
    payment = await svc.get_payment(db, payment_id)
    if payment is None or payment.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "To'lov topilmadi")
    return payment


@router.get("/admin/payments", response_model=list[AdminPaymentOut])
async def admin_payments(
    _admin: AdminOnly, db: DbSession,
    status_filter: str | None = Query(None, alias="status", pattern="^(pending|paid|cancelled|refunded)$"),
    limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
) -> list[AdminPaymentOut]:
    stmt = select(Payment, User).join(User, User.id == Payment.user_id)
    if status_filter:
        stmt = stmt.where(Payment.status == status_filter)
    rows = (await db.execute(stmt.order_by(Payment.created_at.desc()).offset(offset).limit(limit))).all()
    return [
        AdminPaymentOut(**PaymentOut.model_validate(p, from_attributes=True).model_dump(), user_id=u.id, user_name=u.name, user_email=u.email)
        for p, u in rows
    ]


