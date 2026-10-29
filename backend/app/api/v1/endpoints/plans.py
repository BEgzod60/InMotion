"""Subscription plans: public read for /app/premium, admin CRUD to manage them.

The admin routes depend on AdminOnly, so authorisation is enforced here and
not in the frontend router. Mutations are written to `audit_log`.
"""

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import AdminOnly, DbSession
from app.models.plan import Plan
from app.schemas.plan import PlanCreate, PlanOut, PlanUpdate
from app.services import settings_service

router = APIRouter(tags=["plans"])


@router.get("/plans", response_model=list[PlanOut])
async def list_public_plans(db: DbSession) -> list[Plan]:
    result = await db.execute(
        select(Plan).where(Plan.is_active.is_(True)).order_by(Plan.order, Plan.price_per_day)
    )
    return list(result.scalars().all())


@router.get("/admin/plans", response_model=list[PlanOut])
async def admin_list_plans(_admin: AdminOnly, db: DbSession) -> list[Plan]:
    result = await db.execute(select(Plan).order_by(Plan.order, Plan.price_per_day))
    return list(result.scalars().all())


@router.post("/admin/plans", response_model=PlanOut, status_code=status.HTTP_201_CREATED)
async def create_plan(payload: PlanCreate, admin: AdminOnly, db: DbSession) -> Plan:
    plan = Plan(**payload.model_dump())
    db.add(plan)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu slug band")
    await db.refresh(plan)
    await settings_service.log_action(
        db, actor_id=admin.id, action="plan.create", target_type="plan",
        target_id=plan.id, after={"slug": plan.slug, "name": plan.name},
    )
    return plan


@router.patch("/admin/plans/{plan_id}", response_model=PlanOut)
async def update_plan(plan_id: str, payload: PlanUpdate, admin: AdminOnly, db: DbSession) -> Plan:
    plan = await db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tarif topilmadi")

    before = {"slug": plan.slug, "name": plan.name, "is_active": plan.is_active}
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(plan, field, value)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu slug band")
    await db.refresh(plan)
    await settings_service.log_action(
        db, actor_id=admin.id, action="plan.update", target_type="plan",
        target_id=plan.id, before=before,
        after={"slug": plan.slug, "name": plan.name, "is_active": plan.is_active},
    )
    return plan


@router.delete("/admin/plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_plan(plan_id: str, admin: AdminOnly, db: DbSession) -> None:
    """Hiding (`is_active=false`) is the reversible way to take a plan off
    the public page; this removes the row for good."""
    plan = await db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tarif topilmadi")
    snapshot = {"slug": plan.slug, "name": plan.name}
    await db.delete(plan)
    await db.commit()
    await settings_service.log_action(
        db, actor_id=admin.id, action="plan.delete", target_type="plan",
        target_id=plan_id, before=snapshot,
    )
