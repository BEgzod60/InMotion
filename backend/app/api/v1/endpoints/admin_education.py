"""Super Admin: review center applications, block centers, set limits."""

from typing import Optional

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select, update

from app.api.deps import AdminOnly, DbSession
from app.core.time import utcnow
from app.models.education import CenterApplication, CenterMember, CenterPlan, CenterSubscription, EducationCenter
from app.models.user import User
from app.schemas.education import (
    AdminApplicationOut,
    AdminCenterOut,
    AdminCenterUpdate,
    RejectIn,
)
from app.services import entitlements
from app.services.education import audit
from app.services.notifications import notify

router = APIRouter(prefix="/admin/education", tags=["admin-education"])


@router.get("/applications", response_model=list[AdminApplicationOut])
async def list_applications(
    _admin: AdminOnly,
    db: DbSession,
    status_filter: Optional[str] = Query("pending", alias="status", pattern="^(pending|approved|rejected)$"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> list[AdminApplicationOut]:
    stmt = select(CenterApplication, User).join(User, User.id == CenterApplication.applicant_id)
    if status_filter:
        stmt = stmt.where(CenterApplication.status == status_filter)
    rows = (await db.execute(stmt.order_by(CenterApplication.created_at.desc()).offset(offset).limit(limit))).all()
    return [
        AdminApplicationOut(
            **{c: getattr(a, c) for c in (
                "id", "name", "description", "logo_url", "contact_phone", "contact_email", "address",
                "status", "review_note", "center_id", "created_at", "applicant_id",
            )},
            applicant_name=u.name,
            applicant_email=u.email,
        )
        for a, u in rows
    ]


async def _claim(db: DbSession, application_id: str, new_status: str, admin: User, note: Optional[str]) -> CenterApplication:
    """Moves pending -> approved/rejected exactly once (double clicks and two
    admins at the same time cannot both win)."""
    application = await db.get(CenterApplication, application_id)
    if application is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ariza topilmadi")
    result = await db.execute(
        update(CenterApplication)
        .where(CenterApplication.id == application_id, CenterApplication.status == "pending")
        .values(status=new_status, reviewed_by=admin.id, reviewed_at=utcnow(), review_note=note)
    )
    if result.rowcount == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ariza allaqachon ko'rib chiqilgan")
    await db.refresh(application)
    return application


@router.post("/applications/{application_id}/approve", response_model=AdminCenterOut)
async def approve_application(application_id: str, admin: AdminOnly, db: DbSession) -> AdminCenterOut:
    application = await _claim(db, application_id, "approved", admin, None)
    center = EducationCenter(
        name=application.name,
        description=application.description,
        logo_url=application.logo_url,
        contact_phone=application.contact_phone,
        contact_email=application.contact_email,
        address=application.address,
    )
    db.add(center)
    await db.flush()
    application.center_id = center.id
    db.add(CenterMember(center_id=center.id, user_id=application.applicant_id, role="owner"))
    notify(
        db, application.applicant_id, "center_approved", "O'quv markazingiz tasdiqlandi",
        f"{center.name} InMotion Education'da faollashtirildi. Boshqaruv paneliga o'tishingiz mumkin.",
        related_type="center", related_id=center.id, action_url=f"/education/manage/{center.id}",
        params={"center": center.name},
    )
    audit(db, admin.id, "education.application.approve", "application", application.id, center_id=center.id)
    await db.commit()
    return AdminCenterOut(**{c: getattr(center, c) for c in (
        "id", "name", "description", "logo_url", "contact_phone", "contact_email", "address",
        "status", "created_at", "max_students")}, member_count=1)


@router.post("/applications/{application_id}/reject", response_model=dict)
async def reject_application(application_id: str, body: RejectIn, admin: AdminOnly, db: DbSession) -> dict:
    application = await _claim(db, application_id, "rejected", admin, body.note.strip() or None)
    notify(
        db, application.applicant_id, "center_rejected", "O'quv markazi arizasi rad etildi",
        (f"Sabab: {body.note.strip()}" if body.note.strip() else "Arizangiz qabul qilinmadi.")
        + "\n\nMa'lumotlarni to'g'rilab qayta ariza yuborishingiz mumkin.",
        related_type="application", related_id=application.id, action_url="/education",
        params={"note": body.note.strip() or None},
    )
    audit(db, admin.id, "education.application.reject", "application", application.id)
    await db.commit()
    return {"status": "rejected"}


@router.get("/centers", response_model=list[AdminCenterOut])
async def list_centers(
    _admin: AdminOnly, db: DbSession, limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0)
) -> list[AdminCenterOut]:
    counts = (
        select(CenterMember.center_id, func.count(CenterMember.id).label("n"))
        .where(CenterMember.status == "active")
        .group_by(CenterMember.center_id)
        .subquery()
    )
    rows = (
        await db.execute(
            select(EducationCenter, func.coalesce(counts.c.n, 0))
            .outerjoin(counts, counts.c.center_id == EducationCenter.id)
            .order_by(EducationCenter.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    ).all()
    subs = {
        sub.center_id: (plan.slug, entitlements.effective_status(sub, utcnow()))
        for sub, plan in (
            await db.execute(
                select(CenterSubscription, CenterPlan)
                .join(CenterPlan, CenterPlan.id == CenterSubscription.plan_id)
                .where(CenterSubscription.center_id.in_([c.id for c, _ in rows]))
            )
        ).all()
    } if rows else {}
    return [
        AdminCenterOut(**{c: getattr(center, c) for c in (
            "id", "name", "description", "logo_url", "contact_phone", "contact_email", "address",
            "status", "created_at", "max_students")}, member_count=n,
            plan_slug=subs.get(center.id, (None, None))[0], subscription_status=subs.get(center.id, (None, None))[1])
        for center, n in rows
    ]


@router.patch("/centers/{center_id}", response_model=dict)
async def update_center(center_id: str, body: AdminCenterUpdate, admin: AdminOnly, db: DbSession) -> dict:
    center = await db.get(EducationCenter, center_id)
    if center is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Markaz topilmadi")
    data = body.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(center, field, value)
    audit(db, admin.id, "education.center.admin_update", "center", center.id, **data)
    await db.commit()
    return {"status": center.status, "max_students": center.max_students}
