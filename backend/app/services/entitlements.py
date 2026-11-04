"""What a center's plan allows, enforced on the backend.

* A center **without** a `CenterSubscription` row keeps the legacy behaviour:
  every feature, no plan limits (only the Super Admin's `max_students`).
* With a subscription the plan's limits and feature list apply.
* After `current_period_end` (and `grace_until`) the center becomes read-only:
  nothing new can be created or invited, but students keep taking assigned
  tests and everyone keeps seeing their data. Nothing is ever deleted.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.time import as_aware, utcnow
from app.models.education import CenterMember, CenterPlan, CenterSubscription, EducationCenter

FEATURES = ("custom_tests", "live_exams", "ai_import", "export", "analytics", "parent_notifications")
STAFF_ROLES = ("owner", "admin", "teacher", "group_manager")


@dataclass
class Entitlements:
    status: str  # legacy | trial | active | past_due | expired
    plan_slug: Optional[str] = None
    plan_name: Optional[str] = None
    max_students: Optional[int] = None
    max_staff: Optional[int] = None
    features: Optional[frozenset] = None  # None = every feature
    current_period_end: Optional[datetime] = None
    grace_until: Optional[datetime] = None

    @property
    def writable(self) -> bool:
        return self.status != "expired"

    def has(self, feature: str) -> bool:
        return self.features is None or feature in self.features


def _lowest(*values: Optional[int]) -> Optional[int]:
    present = [v for v in values if v is not None]
    return min(present) if present else None


def effective_status(sub: CenterSubscription, now: datetime) -> str:
    """Stored status, moved on by the clock: a lapsed period is past_due while
    the grace window lasts and expired afterwards."""
    if sub.status == "expired":
        return "expired"
    end = as_aware(sub.current_period_end) if sub.current_period_end else None
    grace = as_aware(sub.grace_until) if sub.grace_until else None
    if sub.status == "past_due":
        return "past_due" if grace is None or now <= grace else "expired"
    if end is not None and now > end:
        return "past_due" if grace is not None and now <= grace else "expired"
    return sub.status  # trial | active


async def load_entitlements(db: AsyncSession, center: EducationCenter) -> Entitlements:
    row = (
        await db.execute(
            select(CenterSubscription, CenterPlan)
            .join(CenterPlan, CenterPlan.id == CenterSubscription.plan_id)
            .where(CenterSubscription.center_id == center.id)
        )
    ).first()
    if row is None:
        return Entitlements(status="legacy", max_students=center.max_students)
    sub, plan = row
    return Entitlements(
        status=effective_status(sub, utcnow()),
        plan_slug=plan.slug,
        plan_name=plan.name,
        max_students=_lowest(plan.max_students, center.max_students),
        max_staff=plan.max_staff,
        features=frozenset(plan.features or []),
        current_period_end=sub.current_period_end,
        grace_until=sub.grace_until,
    )


async def usage(db: AsyncSession, center_id: str) -> dict[str, int]:
    rows = (
        await db.execute(
            select(CenterMember.role, func.count(CenterMember.id))
            .where(CenterMember.center_id == center_id, CenterMember.status == "active")
            .group_by(CenterMember.role)
        )
    ).all()
    by_role = dict(rows)
    return {
        "students": by_role.get("student", 0),
        "staff": sum(n for role, n in by_role.items() if role in STAFF_ROLES),
    }


def _payment_required(message: str) -> HTTPException:
    return HTTPException(status.HTTP_402_PAYMENT_REQUIRED, message)


async def require_writable(db: AsyncSession, access) -> Entitlements:
    """Creating anything new needs a subscription that is not lapsed."""
    ent = await load_entitlements(db, access.center)
    if not access.is_super_admin and not ent.writable:
        raise _payment_required("Markaz obunasi tugagan: yangi ma'lumot qo'shib bo'lmaydi. Mavjud ma'lumotlar saqlanadi.")
    return ent


async def require_feature(db: AsyncSession, access, feature: str, *, write: bool = True) -> Entitlements:
    """`write=False` for read-only features (analytics, export): a lapsed
    subscription still lets people look at their data."""
    ent = await require_writable(db, access) if write else await load_entitlements(db, access.center)
    if not access.is_super_admin and not ent.has(feature):
        raise _payment_required("Bu imkoniyat markaz tarifiga kirmagan. Tarifni yangilang.")
    return ent


async def check_seat(db: AsyncSession, center: EducationCenter, role: str) -> None:
    """Room for one more member in `role`? Raises 409 (as the old student limit did)."""
    ent = await load_entitlements(db, center)
    counts = await usage(db, center.id)
    if role == "student":
        if ent.max_students is not None and counts["students"] >= ent.max_students:
            raise HTTPException(status.HTTP_409_CONFLICT, "Markazda o'quvchilar limiti to'lgan")
    elif ent.max_staff is not None and counts["staff"] >= ent.max_staff:
        raise HTTPException(status.HTTP_409_CONFLICT, "Markazda xodimlar limiti to'lgan")


DEFAULT_PLANS = (
    # slug, name, max_students, max_staff, features, sort_order
    ("starter", "Starter", 50, 3, ["custom_tests", "analytics"], 1),
    ("growth", "Growth", 300, 15, list(FEATURES), 2),
    ("enterprise", "Enterprise", None, None, list(FEATURES), 3),
)


async def seed_default_plans(db: AsyncSession) -> int:
    """Inserts the plans that are missing (never touches existing ones, so the
    Super Admin's edits survive). The migration seeds the same rows; this is for
    databases built without migrations (tests, local scratch DBs)."""
    have = set((await db.execute(select(CenterPlan.slug))).scalars().all())
    added = 0
    for slug, name, students, staff, features, order in DEFAULT_PLANS:
        if slug not in have:
            db.add(CenterPlan(slug=slug, name=name, max_students=students, max_staff=staff, features=features, sort_order=order))
            added += 1
    await db.commit()
    return added
