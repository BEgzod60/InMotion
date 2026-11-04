"""Parent portal: verified guardian <-> student links.

Three audiences, one table:
* student   `/me/guardians`   makes a one-time code, confirms or ends links
* guardian  `/parent/...`     redeems a code / center link, sees the child
* center    `/education/centers/{id}/guardian-*`  vouches for a guardian

Every state change is audited and the other side is notified. Errors on the
secret-redeeming routes are deliberately uniform so codes cannot be probed."""

from datetime import timedelta
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.api.deps import AdminOnly, CurrentUser, DbSession
from app.core.time import utcnow
from app.models.education import (
    CenterMember,
    EducationCenter,
    GuardianDelivery,
    GuardianInvite,
    GuardianLink,
    GuardianPreference,
)
from app.models.user import User
from app.schemas.common import UtcDatetime
from app.services import demo as demo_service
from app.services import entitlements
from app.services import guardians as g
from app.services import parent_notifications as pn
from app.services.education import StaffAccess, audit, hash_token, mask_email, new_link_token, visible_student_ids
from app.services.notifications import notify
from app.services.rate_limit import enforce_rate_limit

parent_router = APIRouter(prefix="/parent", tags=["parent"])
admin_router = APIRouter(prefix="/admin/education", tags=["admin-education"])
student_router = APIRouter(prefix="/me/guardians", tags=["guardians"])
center_router = APIRouter(prefix="/education", tags=["education-guardians"])

BAD_CODE = "Kod noto'g'ri yoki muddati tugagan"


# ----------------------------------------------------------------- schemas
class CodeOut(BaseModel):
    code: str
    expires_at: UtcDatetime


class RedeemIn(BaseModel):
    code: str = Field(min_length=4, max_length=32)
    relationship: str = Field(default="guardian", pattern="^(father|mother|guardian|other)$")


class AcceptIn(BaseModel):
    relationship: str = Field(default="guardian", pattern="^(father|mother|guardian|other)$")


class LinkStateOut(BaseModel):
    link_id: str
    status: str


class StudentLinkOut(BaseModel):
    link_id: str
    guardian_name: Optional[str]
    guardian_email_masked: str
    guardian_avatar_url: Optional[str]
    relationship: str
    status: str
    method: str
    center_name: Optional[str]
    created_at: UtcDatetime


class ChildOut(BaseModel):
    link_id: str
    student_id: str
    name: Optional[str]
    avatar_url: Optional[str]
    relationship: str
    status: str
    method: str
    centers: list[str]
    tests_completed: Optional[int] = None
    average_percentage: Optional[float] = None
    next_exam: Optional[UtcDatetime] = None


class ResultOut(BaseModel):
    test_title: str
    subject: Optional[str]
    center_name: str
    submitted_at: Optional[UtcDatetime]
    released: bool
    percentage: Optional[float]
    passed: Optional[bool]


class UpcomingOut(BaseModel):
    title: str
    center_name: str
    start_at: UtcDatetime
    end_at: UtcDatetime
    duration_minutes: int


class TrendPoint(BaseModel):
    date: str
    average: float
    attempts: int


class CenterRef(BaseModel):
    id: str
    name: str
    logo_url: Optional[str]


class ChildDetailOut(BaseModel):
    student_id: str
    name: Optional[str]
    avatar_url: Optional[str]
    relationship: str
    centers: list[CenterRef]
    tests_completed: int
    average_percentage: Optional[float]
    results: list[ResultOut]
    upcoming: list[UpcomingOut]
    trend: list[TrendPoint]


class InvitePreviewOut(BaseModel):
    center_name: str
    student_first_name: str
    expires_at: UtcDatetime


class CenterInviteOut(BaseModel):
    token: str
    expires_at: UtcDatetime


class CenterLinkOut(BaseModel):
    link_id: str
    student_id: str
    student_name: Optional[str]
    guardian_name: Optional[str]
    guardian_email_masked: str
    relationship: str
    status: str
    created_at: UtcDatetime


# ----------------------------------------------------------------- helpers
def _first_name(name: Optional[str]) -> str:
    return (name or "").split(" ")[0] or "—"


async def _find_invite(db: DbSession, kind: str, secret_hash: str) -> Optional[GuardianInvite]:
    inv = (
        await db.execute(select(GuardianInvite).where(GuardianInvite.token_hash == secret_hash, GuardianInvite.kind == kind))
    ).scalar_one_or_none()
    if inv is None or inv.used_at is not None or g.expired(inv.expires_at):
        return None
    return inv


async def _claim_invite(db: DbSession, inv: GuardianInvite, user: User) -> bool:
    """Marks the invite used exactly once, even if two requests race."""
    res = await db.execute(
        update(GuardianInvite)
        .where(GuardianInvite.id == inv.id, GuardianInvite.used_at.is_(None))
        .values(used_at=utcnow(), used_by=user.id)
    )
    return res.rowcount == 1


async def _open_link(
    db: DbSession, guardian: User, student: User, *, method: str, status_: str, center_id: Optional[str], relationship: str
) -> GuardianLink:
    """New request, or re-opens an ended one. Refuses duplicates and self links."""
    if guardian.id == student.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "O'zingizga ulanib bo'lmaydi")
    link = (
        await db.execute(
            select(GuardianLink).where(GuardianLink.guardian_id == guardian.id, GuardianLink.student_id == student.id)
        )
    ).scalar_one_or_none()
    if link is not None and link.status in g.LIVE_STATUSES:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu o'quvchi bilan bog'lanish allaqachon mavjud")
    if await g.live_guardian_count(db, student.id) >= g.MAX_GUARDIANS_PER_STUDENT:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu o'quvchiga ulangan ota-onalar soni limitga yetgan")
    if link is None:
        link = GuardianLink(guardian_id=guardian.id, student_id=student.id, method=method, status=status_)
        db.add(link)
    link.status, link.method, link.center_id, link.relationship_kind = status_, method, center_id, relationship
    link.decided_by = link.decided_at = link.revoked_by = link.revoked_at = None
    return link



# ----------------------------------------------------------------- student side
@student_router.post("/code", response_model=CodeOut)
async def make_code(request: Request, user: CurrentUser, db: DbSession) -> CodeOut:
    """A fresh code replaces any unused one. It is shown once; only its hash is stored."""
    await demo_service.forbid_demo(db, user)
    await enforce_rate_limit(request, "guardian_code", limit=5, window_seconds=3600, key=user.id)
    await db.execute(
        update(GuardianInvite)
        .where(GuardianInvite.student_id == user.id, GuardianInvite.kind == "child_code", GuardianInvite.used_at.is_(None))
        .values(expires_at=utcnow())
    )
    expires = utcnow() + timedelta(hours=g.CODE_TTL_HOURS)
    for _ in range(5):  # a hash collision is astronomically unlikely, but cheap to survive
        code = g.new_code()
        db.add(GuardianInvite(
            kind="child_code", student_id=user.id, created_by=user.id,
            token_hash=hash_token(g.normalize_code(code)), expires_at=expires,
        ))
        try:
            await db.flush()
            break
        except IntegrityError:
            await db.rollback()
    else:  # pragma: no cover
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Kod yaratib bo'lmadi, qayta urinib ko'ring")
    audit(db, user.id, "guardian.code.create", "user", user.id)
    await db.commit()
    return CodeOut(code=code, expires_at=expires)


async def _student_links(db: DbSession, student_id: str) -> list[StudentLinkOut]:
    rows = (
        await db.execute(
            select(GuardianLink, User, EducationCenter.name)
            .join(User, User.id == GuardianLink.guardian_id)
            .outerjoin(EducationCenter, EducationCenter.id == GuardianLink.center_id)
            .where(GuardianLink.student_id == student_id, GuardianLink.status.in_(g.LIVE_STATUSES))
            .order_by(GuardianLink.created_at.desc())
        )
    ).all()
    return [
        StudentLinkOut(
            link_id=l.id, guardian_name=u.name, guardian_email_masked=mask_email(u.email), guardian_avatar_url=u.avatar_url,
            relationship=l.relationship_kind, status=l.status, method=l.method, center_name=center_name, created_at=l.created_at,
        )
        for l, u, center_name in rows
    ]


@student_router.get("", response_model=list[StudentLinkOut])
async def my_guardians(user: CurrentUser, db: DbSession) -> list[StudentLinkOut]:
    return await _student_links(db, user.id)


async def _student_link(db: DbSession, user: User, link_id: str) -> GuardianLink:
    link = await db.get(GuardianLink, link_id)
    if link is None or link.student_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "So'rov topilmadi")
    return link


async def _transition(db: DbSession, link: GuardianLink, allowed: tuple[str, ...], new: str, actor: User) -> bool:
    """Compare-and-set on the status, so double clicks and races act once."""
    values = {"status": new}
    if new in ("active", "rejected"):
        values.update(decided_by=actor.id, decided_at=utcnow())
    else:
        values.update(revoked_by=actor.id, revoked_at=utcnow())
    res = await db.execute(
        update(GuardianLink).where(GuardianLink.id == link.id, GuardianLink.status.in_(allowed)).values(**values)
    )
    return res.rowcount == 1


@student_router.post("/{link_id}/confirm", response_model=LinkStateOut)
async def student_confirm(link_id: str, user: CurrentUser, db: DbSession) -> LinkStateOut:
    link = await _student_link(db, user, link_id)
    # Only the child-code path is the student's to confirm; center requests wait for the center.
    if link.method != "child_code" or not await _transition(db, link, ("pending",), "active", user):
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu so'rovni tasdiqlab bo'lmaydi")
    notify(db, link.guardian_id, "guardian_active", "Bog'lanish tasdiqlandi", f"{user.name or 'O\'quvchi'} bog'lanishni tasdiqladi.",
           related_type="guardian_link", related_id=link.id, action_url="/parent", params={"student": user.name})
    audit(db, user.id, "guardian.confirm", "guardian_link", link.id, by="student")
    await db.commit()
    return LinkStateOut(link_id=link.id, status="active")


@student_router.post("/{link_id}/reject", response_model=LinkStateOut)
async def student_reject(link_id: str, user: CurrentUser, db: DbSession) -> LinkStateOut:
    link = await _student_link(db, user, link_id)
    if not await _transition(db, link, ("pending", "verification_required"), "rejected", user):
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu so'rovni rad etib bo'lmaydi")
    notify(db, link.guardian_id, "guardian_rejected", "Bog'lanish rad etildi", f"{user.name or 'O\'quvchi'} bog'lanishni rad etdi.",
           related_type="guardian_link", related_id=link.id, action_url="/parent", params={"student": user.name})
    audit(db, user.id, "guardian.reject", "guardian_link", link.id, by="student")
    await db.commit()
    return LinkStateOut(link_id=link.id, status="rejected")


@student_router.post("/{link_id}/revoke", response_model=LinkStateOut)
async def student_revoke(link_id: str, user: CurrentUser, db: DbSession) -> LinkStateOut:
    link = await _student_link(db, user, link_id)
    if not await _transition(db, link, ("active",), "revoked", user):
        raise HTTPException(status.HTTP_409_CONFLICT, "Faol bo'lmagan bog'lanishni bekor qilib bo'lmaydi")
    notify(db, link.guardian_id, "guardian_revoked", "Bog'lanish bekor qilindi", f"{user.name or 'O\'quvchi'} bog'lanishni bekor qildi.",
           related_type="guardian_link", related_id=link.id, action_url="/parent", params={"name": user.name})
    audit(db, user.id, "guardian.revoke", "guardian_link", link.id, by="student")
    await db.commit()
    return LinkStateOut(link_id=link.id, status="revoked")


# ----------------------------------------------------------------- guardian side
@parent_router.post("/links/redeem", response_model=LinkStateOut, status_code=status.HTTP_201_CREATED)
async def redeem_code(body: RedeemIn, request: Request, user: CurrentUser, db: DbSession) -> LinkStateOut:
    await demo_service.forbid_demo(db, user)
    await enforce_rate_limit(request, "guardian_redeem_user", limit=5, window_seconds=600, key=user.id)
    await enforce_rate_limit(request, "guardian_redeem_ip", limit=20, window_seconds=600)
    inv = await _find_invite(db, "child_code", hash_token(g.normalize_code(body.code)))
    if inv is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, BAD_CODE)
    student = await db.get(User, inv.student_id)
    if student is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, BAD_CODE)
    link = await _open_link(db, user, student, method="child_code", status_="pending", center_id=None, relationship=body.relationship)
    if not await _claim_invite(db, inv, user):
        await db.rollback()
        raise HTTPException(status.HTTP_404_NOT_FOUND, BAD_CODE)
    await db.flush()
    notify(db, student.id, "guardian_request", "Ota-ona bog'lanish so'ramoqda",
           f"{user.name or 'Foydalanuvchi'} sizning ota-onangiz sifatida bog'lanmoqchi. Tasdiqlaysizmi?",
           related_type="guardian_link", related_id=link.id, action_url="/app/guardians", params={"guardian": user.name})
    audit(db, user.id, "guardian.redeem", "guardian_link", link.id, student_id=student.id)
    await db.commit()
    return LinkStateOut(link_id=link.id, status="pending")


@parent_router.get("/invites/{token}", response_model=InvitePreviewOut)
async def preview_invite(token: str, request: Request, user: CurrentUser, db: DbSession) -> InvitePreviewOut:
    await enforce_rate_limit(request, "guardian_invite_peek", limit=30, window_seconds=600, key=user.id)
    inv = await _find_invite(db, "center_link", hash_token(token))
    if inv is None or inv.center_id is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Havola yaroqsiz yoki muddati tugagan")
    student, center = await db.get(User, inv.student_id), await db.get(EducationCenter, inv.center_id)
    if student is None or center is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Havola yaroqsiz yoki muddati tugagan")
    return InvitePreviewOut(center_name=center.name, student_first_name=_first_name(student.name), expires_at=inv.expires_at)


@parent_router.post("/invites/{token}/accept", response_model=LinkStateOut, status_code=status.HTTP_201_CREATED)
async def accept_invite(token: str, body: AcceptIn, request: Request, user: CurrentUser, db: DbSession) -> LinkStateOut:
    await demo_service.forbid_demo(db, user)
    await enforce_rate_limit(request, "guardian_invite_accept", limit=10, window_seconds=600, key=user.id)
    inv = await _find_invite(db, "center_link", hash_token(token))
    if inv is None or inv.center_id is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Havola yaroqsiz yoki muddati tugagan")
    student, center = await db.get(User, inv.student_id), await db.get(EducationCenter, inv.center_id)
    still_member = (
        await db.execute(
            select(CenterMember.id).where(
                CenterMember.center_id == inv.center_id, CenterMember.user_id == inv.student_id,
                CenterMember.role == "student", CenterMember.status == "active",
            )
        )
    ).first()
    if student is None or center is None or center.status != "active" or not still_member:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Havola yaroqsiz yoki muddati tugagan")
    link = await _open_link(db, user, student, method="center_invite", status_="verification_required",
                            center_id=inv.center_id, relationship=body.relationship)
    if not await _claim_invite(db, inv, user):
        await db.rollback()
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Havola yaroqsiz yoki muddati tugagan")
    await db.flush()
    notify(db, inv.created_by, "guardian_confirm_needed", "Ota-ona tasdiqlashni kutmoqda",
           f"{user.name or 'Foydalanuvchi'} {student.name or 'o\'quvchi'}ning ota-onasi sifatida qo'shildi. Tasdiqlang yoki rad eting.",
           related_type="guardian_link", related_id=link.id, action_url=f"/education/manage/{center.id}/parents",
           params={"guardian": user.name, "student": student.name, "center": center.name})
    notify(db, student.id, "guardian_request", "Ota-ona bog'lanish so'ramoqda",
           f"{user.name or 'Foydalanuvchi'} sizning ota-onangiz sifatida bog'lanmoqchi. Markaz tasdiqlagach faollashadi.",
           related_type="guardian_link", related_id=link.id, action_url="/app/guardians", params={"guardian": user.name})
    audit(db, user.id, "guardian.invite_accept", "guardian_link", link.id, student_id=student.id, center_id=center.id)
    await db.commit()
    return LinkStateOut(link_id=link.id, status="verification_required")


@parent_router.get("/children", response_model=list[ChildOut])
async def my_children(user: CurrentUser, db: DbSession) -> list[ChildOut]:
    rows = (
        await db.execute(
            select(GuardianLink, User)
            .join(User, User.id == GuardianLink.student_id)
            .where(GuardianLink.guardian_id == user.id, GuardianLink.status.in_(g.LIVE_STATUSES))
            .order_by(User.name)
        )
    ).all()
    out: list[ChildOut] = []
    for link, student in rows:
        item = ChildOut(
            link_id=link.id, student_id=student.id, name=student.name, avatar_url=student.avatar_url,
            relationship=link.relationship_kind, status=link.status, method=link.method, centers=[],
        )
        if link.status == "active":  # pending links see nothing at all
            scope = await g.scope_of(db, link)
            results = await g.results_of(db, student.id, scope.ids)
            exams = await g.upcoming_exams(db, student.id, scope.ids)
            item.centers = [c.name for c in scope.centers]
            item.tests_completed = len(results)
            item.average_percentage = g.average_of(results)
            item.next_exam = exams[0]["start_at"] if exams else None
        out.append(item)
    return out


async def _my_link(db: DbSession, user: User, link_id: str) -> GuardianLink:
    link = await db.get(GuardianLink, link_id)
    if link is None or link.guardian_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topilmadi")
    return link


@parent_router.get("/children/{student_id}", response_model=ChildDetailOut)
async def child_detail(student_id: str, user: CurrentUser, db: DbSession) -> ChildDetailOut:
    """404 for everyone who is not an *active* guardian of this student, so the
    response never says whether the student exists."""
    link = (
        await db.execute(
            select(GuardianLink).where(
                GuardianLink.guardian_id == user.id, GuardianLink.student_id == student_id, GuardianLink.status == "active"
            )
        )
    ).scalar_one_or_none()
    student = await db.get(User, student_id) if link else None
    if link is None or student is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topilmadi")
    scope = await g.scope_of(db, link)
    results = await g.results_of(db, student.id, scope.ids)
    return ChildDetailOut(
        student_id=student.id, name=student.name, avatar_url=student.avatar_url, relationship=link.relationship_kind,
        centers=[CenterRef(id=c.id, name=c.name, logo_url=c.logo_url) for c in scope.centers],
        tests_completed=len(results), average_percentage=g.average_of(results),
        results=[ResultOut(**r) for r in results],
        upcoming=[UpcomingOut(**e) for e in await g.upcoming_exams(db, student.id, scope.ids)],
        trend=[TrendPoint(**p) for p in g.trend_of(results)],
    )


@parent_router.post("/links/{link_id}/revoke", response_model=LinkStateOut)
async def guardian_revoke(link_id: str, user: CurrentUser, db: DbSession) -> LinkStateOut:
    link = await _my_link(db, user, link_id)
    if not await _transition(db, link, ("active", "pending", "verification_required"), "revoked", user):
        raise HTTPException(status.HTTP_409_CONFLICT, "Bog'lanish allaqachon tugagan")
    notify(db, link.student_id, "guardian_revoked", "Ota-ona bog'lanishni bekor qildi", f"{user.name or 'Foydalanuvchi'} bog'lanishni bekor qildi.",
           related_type="guardian_link", related_id=link.id, action_url="/app/guardians", params={"name": user.name})
    audit(db, user.id, "guardian.revoke", "guardian_link", link.id, by="guardian")
    await db.commit()
    return LinkStateOut(link_id=link.id, status="revoked")


# ----------------------------------------------------------------- center side
async def _visible_student(db: DbSession, access, student_id: str) -> User:
    """An active student of THIS center whom the actor may manage (teachers and
    group managers: only their own groups)."""
    member = (
        await db.execute(
            select(CenterMember.id).where(
                CenterMember.center_id == access.center.id, CenterMember.user_id == student_id,
                CenterMember.role == "student", CenterMember.status == "active",
            )
        )
    ).first()
    visible = await visible_student_ids(db, access)
    student = await db.get(User, student_id) if member else None
    if student is None or (visible is not None and student_id not in visible):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "O'quvchi topilmadi")
    return student


@center_router.post("/centers/{center_id}/students/{student_id}/guardian-invites", response_model=CenterInviteOut, status_code=status.HTTP_201_CREATED)
async def create_center_invite(student_id: str, request: Request, access: StaffAccess, db: DbSession) -> CenterInviteOut:
    """The center vouches that whoever opens this link is the student's guardian.
    The link is shown once, works once and expires; the guardian then waits for
    the center to confirm the person who actually used it."""
    await demo_service.forbid_demo(db, access.user)
    await entitlements.require_feature(db, access, "parent_notifications")
    await enforce_rate_limit(request, "guardian_center_invite", limit=20, window_seconds=3600, key=access.user.id)
    student = await _visible_student(db, access, student_id)
    token, digest = new_link_token()
    expires = utcnow() + timedelta(days=g.CENTER_INVITE_TTL_DAYS)
    db.add(GuardianInvite(kind="center_link", student_id=student.id, center_id=access.center.id,
                          created_by=access.user.id, token_hash=digest, expires_at=expires))
    audit(db, access.user.id, "guardian.center_invite", "user", student.id, center_id=access.center.id)
    await db.commit()
    return CenterInviteOut(token=token, expires_at=expires)


@center_router.get("/centers/{center_id}/guardian-links", response_model=list[CenterLinkOut])
async def center_links(access: StaffAccess, db: DbSession) -> list[CenterLinkOut]:
    visible = await visible_student_ids(db, access)
    stmt = (
        select(GuardianLink, User)
        .where(GuardianLink.center_id == access.center.id, GuardianLink.status.in_(g.LIVE_STATUSES))
        .order_by(GuardianLink.created_at.desc())
        .limit(200)
    )
    if visible is not None:
        stmt = stmt.where(GuardianLink.student_id.in_(visible or {""}))
    rows = (await db.execute(stmt.join(User, User.id == GuardianLink.guardian_id))).all()
    students = {u.id: u.name for u in (await db.execute(select(User).where(User.id.in_({l.student_id for l, _ in rows} or {""})))).scalars()}
    return [
        CenterLinkOut(link_id=l.id, student_id=l.student_id, student_name=students.get(l.student_id), guardian_name=u.name,
                      guardian_email_masked=mask_email(u.email), relationship=l.relationship_kind, status=l.status, created_at=l.created_at)
        for l, u in rows
    ]


async def _center_link(db: DbSession, access, link_id: str) -> GuardianLink:
    link = await db.get(GuardianLink, link_id)
    if link is None or link.center_id != access.center.id or link.method != "center_invite":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "So'rov topilmadi")
    await _visible_student(db, access, link.student_id)
    return link


@center_router.post("/centers/{center_id}/guardian-links/{link_id}/confirm", response_model=LinkStateOut)
async def center_confirm(link_id: str, access: StaffAccess, db: DbSession) -> LinkStateOut:
    link = await _center_link(db, access, link_id)
    if not await _transition(db, link, ("verification_required",), "active", access.user):
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu so'rovni tasdiqlab bo'lmaydi")
    student = await db.get(User, link.student_id)
    notify(db, link.guardian_id, "guardian_active", "Bog'lanish tasdiqlandi", f"{access.center.name} bog'lanishni tasdiqladi.",
           related_type="guardian_link", related_id=link.id, action_url="/parent",
           params={"student": student.name if student else None, "center": access.center.name})
    notify(db, link.student_id, "guardian_linked", "Ota-ona ulandi", "Ota-onangiz natijalaringizni ko'ra oladi. Istalgan vaqt bekor qilishingiz mumkin.",
           related_type="guardian_link", related_id=link.id, action_url="/app/guardians", params={"center": access.center.name})
    audit(db, access.user.id, "guardian.confirm", "guardian_link", link.id, by="center", center_id=access.center.id)
    await db.commit()
    return LinkStateOut(link_id=link.id, status="active")


@center_router.post("/centers/{center_id}/guardian-links/{link_id}/reject", response_model=LinkStateOut)
async def center_reject(link_id: str, access: StaffAccess, db: DbSession) -> LinkStateOut:
    link = await _center_link(db, access, link_id)
    if not await _transition(db, link, ("verification_required",), "rejected", access.user):
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu so'rovni rad etib bo'lmaydi")
    student = await db.get(User, link.student_id)
    notify(db, link.guardian_id, "guardian_rejected", "Bog'lanish rad etildi", f"{access.center.name} bog'lanishni tasdiqlamadi.",
           related_type="guardian_link", related_id=link.id, action_url="/parent",
           params={"student": student.name if student else None, "center": access.center.name})
    audit(db, access.user.id, "guardian.reject", "guardian_link", link.id, by="center", center_id=access.center.id)
    await db.commit()
    return LinkStateOut(link_id=link.id, status="rejected")


@center_router.post("/centers/{center_id}/guardian-links/{link_id}/revoke", response_model=LinkStateOut)
async def center_revoke(link_id: str, access: StaffAccess, db: DbSession) -> LinkStateOut:
    link = await _center_link(db, access, link_id)
    if not await _transition(db, link, ("active",), "revoked", access.user):
        raise HTTPException(status.HTTP_409_CONFLICT, "Faol bo'lmagan bog'lanishni bekor qilib bo'lmaydi")
    for uid in (link.guardian_id, link.student_id):
        notify(db, uid, "guardian_revoked", "Bog'lanish bekor qilindi", f"{access.center.name} bog'lanishni bekor qildi.",
               related_type="guardian_link", related_id=link.id, action_url="/parent" if uid == link.guardian_id else "/app/guardians",
               params={"name": access.center.name})
    audit(db, access.user.id, "guardian.revoke", "guardian_link", link.id, by="center", center_id=access.center.id)
    await db.commit()
    return LinkStateOut(link_id=link.id, status="revoked")


# ----------------------------------------------------------------- notification preferences
class PrefOut(BaseModel):
    telegram_linked: bool
    telegram_enabled: bool
    telegram_problem: bool  # a delivery was refused for good (bot blocked): Telegram was switched off
    include_scores: bool
    notify_exams: bool
    notify_results: bool
    notify_announcements: bool
    weekly_report: str


class PrefIn(BaseModel):
    telegram_enabled: Optional[bool] = None
    include_scores: Optional[bool] = None
    notify_exams: Optional[bool] = None
    notify_results: Optional[bool] = None
    notify_announcements: Optional[bool] = None
    weekly_report: Optional[str] = Field(default=None, pattern="^(off|weekly|monthly)$")


async def _pref_out(db: DbSession, user: User) -> PrefOut:
    prefs = await pn.prefs_of(db, user.id)
    week_ago = utcnow() - timedelta(days=7)
    problem = (
        await db.execute(
            select(GuardianDelivery.id).where(
                GuardianDelivery.guardian_id == user.id, GuardianDelivery.status == "failed",
                GuardianDelivery.last_error.like("permanent:%"), GuardianDelivery.created_at > week_ago,
            ).limit(1)
        )
    ).first() is not None
    return PrefOut(
        telegram_linked=bool(await pn.telegram_chat_id(db, user.id)), telegram_enabled=prefs.telegram_enabled,
        telegram_problem=problem and not prefs.telegram_enabled, include_scores=prefs.include_scores, notify_exams=prefs.notify_exams,
        notify_results=prefs.notify_results, notify_announcements=prefs.notify_announcements, weekly_report=prefs.weekly_report,
    )


@parent_router.get("/preferences", response_model=PrefOut)
async def get_parent_preferences(user: CurrentUser, db: DbSession) -> PrefOut:
    return await _pref_out(db, user)


@parent_router.put("/preferences", response_model=PrefOut)
async def set_parent_preferences(body: PrefIn, user: CurrentUser, db: DbSession) -> PrefOut:
    """Telegram stays off until the guardian turns it on, and only works for a
    chat that started the bot (the account linking flow): we never message an
    arbitrary username."""
    await demo_service.forbid_demo(db, user)
    prefs = await pn.prefs_of(db, user.id)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("telegram_enabled") and not await pn.telegram_chat_id(db, user.id):
        raise HTTPException(status.HTTP_409_CONFLICT, "Avval Telegram hisobingizni ulang (botga /start yuboring)")
    for field, value in changes.items():
        setattr(prefs, field, value)
    db.add(prefs)
    if changes.get("telegram_enabled") is False:  # opting out also drops what is already waiting
        await db.execute(
            update(GuardianDelivery).where(GuardianDelivery.guardian_id == user.id, GuardianDelivery.status == "queued")
            .values(status="skipped", last_error="guardian opted out")
        )
    audit(db, user.id, "guardian.preferences", "user", user.id, **changes)
    await db.commit()
    return await _pref_out(db, user)


class SubjectOut(BaseModel):
    subject: str
    average: float
    tests: int


class ReportOut(BaseModel):
    student_id: str
    name: Optional[str]
    avatar_url: Optional[str]
    centers: list[str]
    days: int
    tests_completed: int
    hidden_results: int
    average_percentage: Optional[float]
    previous_average: Optional[float]
    change: Optional[float]
    active_days: int
    by_subject: list[SubjectOut]
    needs_attention: list[str]
    upcoming_exams: int


@parent_router.get("/reports", response_model=list[ReportOut])
async def my_reports(user: CurrentUser, db: DbSession, days: int = Query(7, ge=7, le=30)) -> list[ReportOut]:
    """Measured numbers per child for the last `days` days; comparisons only when both periods have data."""
    return [ReportOut(**r.__dict__) for r in await pn.build_report(db, user.id, days)]


# ----------------------------------------------------------------- failed delivery report (Super Admin)
class DeliveryRowOut(BaseModel):
    id: str
    event: str
    guardian_email_masked: str
    status: str
    attempts: int
    last_error: Optional[str]
    created_at: UtcDatetime


class DeliveryReportOut(BaseModel):
    counts: dict[str, int]
    problems: list[DeliveryRowOut]


@admin_router.get("/parent-deliveries", response_model=DeliveryReportOut)
async def parent_deliveries(_admin: AdminOnly, db: DbSession, limit: int = Query(50, ge=1, le=200)) -> DeliveryReportOut:
    counts = dict((await db.execute(select(GuardianDelivery.status, func.count(GuardianDelivery.id)).group_by(GuardianDelivery.status))).all())
    rows = (
        await db.execute(
            select(GuardianDelivery, User.email).join(User, User.id == GuardianDelivery.guardian_id)
            .where(GuardianDelivery.status.in_(("failed", "skipped")) | (GuardianDelivery.attempts > 0))
            .order_by(GuardianDelivery.created_at.desc()).limit(limit)
        )
    ).all()
    return DeliveryReportOut(
        counts=counts,
        problems=[DeliveryRowOut(id=d.id, event=d.event, guardian_email_masked=mask_email(email), status=d.status, attempts=d.attempts,
                                 last_error=d.last_error, created_at=d.created_at) for d, email in rows],
    )
