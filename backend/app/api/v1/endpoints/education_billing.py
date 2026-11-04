"""B2B plans: what a center sees (plan, usage, limits) and what the Super Admin
manages (plan limits, a center's subscription).

Taking payment for a plan is not wired yet: the Super Admin sets the
subscription after an invoice is paid. Every change is audited."""

from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select

from app.api.deps import AdminOnly, DbSession
from app.core.time import as_aware, utcnow
from app.models.education import CenterPlan, CenterSubscription, EducationCenter
from app.schemas.common import UtcDatetime
from app.services import entitlements
from app.services.education import ManagerAccess, audit

router = APIRouter(prefix="/education", tags=["education-billing"])
admin_router = APIRouter(prefix="/admin/education", tags=["admin-education"])


class PlanOut(BaseModel):
    id: str
    slug: str
    name: str
    max_students: Optional[int]
    max_staff: Optional[int]
    features: list[str]
    price_monthly_uzs: Optional[int]
    is_active: bool


class PlanUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=64)
    max_students: Optional[int] = Field(default=None, ge=1)  # explicit null = unlimited
    max_staff: Optional[int] = Field(default=None, ge=1)
    features: Optional[list[str]] = None
    price_monthly_uzs: Optional[int] = Field(default=None, ge=0)
    is_active: Optional[bool] = None

    @field_validator("features")
    @classmethod
    def _known(cls, value: Optional[list[str]]) -> Optional[list[str]]:
        if value is None:
            return value
        unknown = set(value) - set(entitlements.FEATURES)
        if unknown:
            raise ValueError(f"Noma'lum imkoniyat: {', '.join(sorted(unknown))}")
        return sorted(set(value))


class SubscriptionIn(BaseModel):
    plan_slug: str
    status: str = Field(pattern="^(trial|active|past_due|expired)$")
    current_period_end: Optional[datetime] = None
    grace_days: int = Field(default=0, ge=0, le=60)


class SubscriptionOut(BaseModel):
    plan_slug: str
    plan_name: str
    status: str  # stored status
    effective_status: str  # after the clock: what is enforced right now
    current_period_end: Optional[UtcDatetime]
    grace_until: Optional[UtcDatetime]


class BillingOut(BaseModel):
    status: str  # legacy | trial | active | past_due | expired
    writable: bool
    plan_slug: Optional[str]
    plan_name: Optional[str]
    current_period_end: Optional[UtcDatetime]
    grace_until: Optional[UtcDatetime]
    max_students: Optional[int]
    max_staff: Optional[int]
    students: int
    staff: int
    features: list[str]  # what is available right now
    over_limit: bool


def _plan_out(p: CenterPlan) -> PlanOut:
    return PlanOut(id=p.id, slug=p.slug, name=p.name, max_students=p.max_students, max_staff=p.max_staff,
                   features=list(p.features or []), price_monthly_uzs=p.price_monthly_uzs, is_active=p.is_active)


@router.get("/centers/{center_id}/billing", response_model=BillingOut)
async def center_billing(access: ManagerAccess, db: DbSession) -> BillingOut:
    ent = await entitlements.load_entitlements(db, access.center)
    counts = await entitlements.usage(db, access.center.id)
    return BillingOut(
        status=ent.status, writable=ent.writable, plan_slug=ent.plan_slug, plan_name=ent.plan_name,
        current_period_end=ent.current_period_end, grace_until=ent.grace_until,
        max_students=ent.max_students, max_staff=ent.max_staff, **counts,
        features=list(entitlements.FEATURES) if ent.features is None else sorted(ent.features),
        over_limit=(ent.max_students is not None and counts["students"] > ent.max_students)
        or (ent.max_staff is not None and counts["staff"] > ent.max_staff),
    )


@admin_router.get("/plans", response_model=list[PlanOut])
async def list_plans(_admin: AdminOnly, db: DbSession) -> list[PlanOut]:
    rows = (await db.execute(select(CenterPlan).order_by(CenterPlan.sort_order))).scalars().all()
    return [_plan_out(p) for p in rows]


@admin_router.patch("/plans/{plan_id}", response_model=PlanOut)
async def update_plan(plan_id: str, body: PlanUpdate, admin: AdminOnly, db: DbSession) -> PlanOut:
    plan = await db.get(CenterPlan, plan_id)
    if plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tarif topilmadi")
    data = body.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(plan, field, value)
    audit(db, admin.id, "education.plan.update", "plan", plan.id, **data)
    await db.commit()
    return _plan_out(plan)


async def _subscription_out(db: DbSession, center_id: str) -> Optional[SubscriptionOut]:
    row = (
        await db.execute(
            select(CenterSubscription, CenterPlan)
            .join(CenterPlan, CenterPlan.id == CenterSubscription.plan_id)
            .where(CenterSubscription.center_id == center_id)
        )
    ).first()
    if row is None:
        return None
    sub, plan = row
    return SubscriptionOut(
        plan_slug=plan.slug, plan_name=plan.name, status=sub.status,
        effective_status=entitlements.effective_status(sub, utcnow()),
        current_period_end=sub.current_period_end, grace_until=sub.grace_until,
    )


@admin_router.get("/centers/{center_id}/subscription", response_model=Optional[SubscriptionOut])
async def get_subscription(center_id: str, _admin: AdminOnly, db: DbSession) -> Optional[SubscriptionOut]:
    if await db.get(EducationCenter, center_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Markaz topilmadi")
    return await _subscription_out(db, center_id)


@admin_router.put("/centers/{center_id}/subscription", response_model=SubscriptionOut)
async def set_subscription(center_id: str, body: SubscriptionIn, admin: AdminOnly, db: DbSession) -> SubscriptionOut:
    if await db.get(EducationCenter, center_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Markaz topilmadi")
    plan = (await db.execute(select(CenterPlan).where(CenterPlan.slug == body.plan_slug))).scalar_one_or_none()
    if plan is None or not plan.is_active:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Tarif topilmadi yoki o'chirilgan")
    end = as_aware(body.current_period_end) if body.current_period_end else None
    if body.status in ("trial", "active") and end is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Faol obuna uchun tugash sanasi kerak")
    grace = end + timedelta(days=body.grace_days) if end and body.grace_days else None
    sub = (
        await db.execute(select(CenterSubscription).where(CenterSubscription.center_id == center_id))
    ).scalar_one_or_none()
    if sub is None:
        sub = CenterSubscription(center_id=center_id, plan_id=plan.id)
        db.add(sub)
    sub.plan_id, sub.status, sub.current_period_end, sub.grace_until = plan.id, body.status, end, grace
    audit(db, admin.id, "education.subscription.set", "center", center_id, plan=plan.slug, status=body.status,
          period_end=end.isoformat() if end else None, grace_days=body.grace_days)
    await db.commit()
    return await _subscription_out(db, center_id)  # type: ignore[return-value]
