"""InMotion Education: applications, centers, members, groups, invitations.

Tests, the exam runner and results live in `education_tests.py`; Super Admin
review lives in `admin_education.py`. Every route that takes a `center_id`
goes through `app.services.education.center_access`, so isolation between
centers is decided in one place.
"""

from datetime import timedelta
from typing import Optional

from fastapi import APIRouter, File, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession
from app.core.time import as_aware, utcnow
from app.models.education import (
    CenterApplication,
    CenterGroup,
    CenterInvitation,
    CenterMember,
    CenterTest,
    EducationCenter,
    GroupStudent,
    TestAssignment,
)
from app.models.user import User
from app.schemas.education import (
    AcceptOut,
    ApplicationIn,
    ApplicationOut,
    CenterOut,
    CenterUpdate,
    GroupIn,
    GroupOut,
    GroupStudentsIn,
    GroupUpdate,
    InvitationIn,
    InvitationOut,
    InvitationPage,
    InvitationResultOut,
    LinkInvitationIn,
    LinkInvitationOut,
    LinkPreviewOut,
    MemberOut,
    MemberPage,
    MoveStudentIn,
    MyCenterOut,
    UserSearchOut,
)
from app.services import demo as demo_service
from app.services import entitlements
from app.services.education import (
    AnyMember,
    ManagerAccess,
    OwnerAccess,
    StaffAccess,
    audit,
    hash_token,
    mask_email,
    new_link_token,
    visible_student_ids,
)
from app.services.media import store_center_logo
from app.services.notifications import notify
from app.services.rate_limit import enforce_rate_limit

router = APIRouter(prefix="/education", tags=["education"])


# --------------------------------------------------------------------------
# logo upload + applications
# --------------------------------------------------------------------------
@router.post("/uploads/logo")
async def upload_logo(request: Request, user: CurrentUser, db: DbSession, file: UploadFile = File(...)) -> dict:
    await demo_service.forbid_demo(db, user)
    await enforce_rate_limit(request, "edu_logo", limit=10, window_seconds=600, key=user.id)
    data = await file.read(2 * 1024 * 1024 + 1)
    url = store_center_logo(data)
    if url is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Logotip PNG, JPG, GIF yoki WebP bo'lishi va 2 MB dan oshmasligi kerak",
        )
    return {"url": url}


@router.post("/applications", response_model=ApplicationOut, status_code=status.HTTP_201_CREATED)
async def submit_application(
    body: ApplicationIn, request: Request, user: CurrentUser, db: DbSession
) -> CenterApplication:
    await demo_service.forbid_demo(db, user)
    await enforce_rate_limit(request, "edu_apply", limit=5, window_seconds=3600, key=user.id)
    pending = (
        await db.execute(
            select(CenterApplication.id).where(
                CenterApplication.applicant_id == user.id, CenterApplication.status == "pending"
            )
        )
    ).first()
    if pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "Sizda ko'rib chiqilayotgan ariza bor")
    application = CenterApplication(applicant_id=user.id, **body.model_dump())
    db.add(application)
    audit(db, user.id, "education.application.submit", "application", application.id, name=body.name)
    await db.commit()
    await db.refresh(application)
    return application


@router.get("/applications/me", response_model=list[ApplicationOut])
async def my_applications(user: CurrentUser, db: DbSession) -> list[CenterApplication]:
    rows = await db.execute(
        select(CenterApplication)
        .where(CenterApplication.applicant_id == user.id)
        .order_by(CenterApplication.created_at.desc())
        .limit(20)
    )
    return list(rows.scalars().all())


# --------------------------------------------------------------------------
# centers
# --------------------------------------------------------------------------
@router.get("/centers", response_model=list[MyCenterOut])
async def my_centers(user: CurrentUser, db: DbSession) -> list[MyCenterOut]:
    rows = await db.execute(
        select(EducationCenter, CenterMember.role)
        .join(CenterMember, CenterMember.center_id == EducationCenter.id)
        .where(
            CenterMember.user_id == user.id,
            CenterMember.status == "active",
            EducationCenter.status == "active",
        )
        .order_by(EducationCenter.name)
    )
    return [
        MyCenterOut(**CenterOut.model_validate(c).model_dump(), my_role=role)
        for c, role in rows.all()
    ]


@router.get("/centers/{center_id}", response_model=MyCenterOut)
async def get_center(access: AnyMember) -> MyCenterOut:
    return MyCenterOut(**CenterOut.model_validate(access.center).model_dump(), my_role=access.role)


@router.patch("/centers/{center_id}", response_model=CenterOut)
async def update_center(body: CenterUpdate, access: OwnerAccess, db: DbSession) -> EducationCenter:
    data = body.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(access.center, field, value)
    audit(db, access.user.id, "education.center.update", "center", access.center.id, fields=list(data))
    await db.commit()
    return access.center


# --------------------------------------------------------------------------
# members
# --------------------------------------------------------------------------
async def _group_names(db: DbSession, center_id: str, user_ids: list[str]) -> dict[str, list[str]]:
    if not user_ids:
        return {}
    rows = await db.execute(
        select(GroupStudent.user_id, CenterGroup.name)
        .join(CenterGroup, CenterGroup.id == GroupStudent.group_id)
        .where(GroupStudent.center_id == center_id, GroupStudent.user_id.in_(user_ids))
    )
    out: dict[str, list[str]] = {}
    for uid, name in rows.all():
        out.setdefault(uid, []).append(name)
    return out


@router.get("/centers/{center_id}/members", response_model=MemberPage)
async def list_members(
    access: StaffAccess,
    db: DbSession,
    role: Optional[str] = Query(None, pattern="^(owner|teacher|student)$"),
    q: Optional[str] = Query(None, max_length=100),
    limit: int = Query(25, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> MemberPage:
    where = [CenterMember.center_id == access.center.id, CenterMember.status == "active"]
    if role:
        where.append(CenterMember.role == role)
    visible = await visible_student_ids(db, access)
    if visible is not None:  # teachers see only their own groups' students
        where += [CenterMember.role == "student", CenterMember.user_id.in_(visible or {""})]
    if q:
        like = f"%{q.strip().lower()}%"
        where.append(or_(func.lower(User.name).like(like), func.lower(User.email).like(like)))

    base = (
        select(CenterMember, User)
        .join(User, User.id == CenterMember.user_id)
        .where(*where)
    )
    total = (
        await db.execute(
            select(func.count()).select_from(
                select(CenterMember.id).join(User, User.id == CenterMember.user_id).where(*where).subquery()
            )
        )
    ).scalar_one()
    rows = (await db.execute(base.order_by(User.name, User.id).offset(offset).limit(limit))).all()
    groups = await _group_names(db, access.center.id, [u.id for _, u in rows])
    return MemberPage(
        total=total,
        limit=limit,
        offset=offset,
        items=[
            MemberOut(
                user_id=u.id,
                name=u.name,
                email_masked=mask_email(u.email),
                avatar_url=u.avatar_url,
                role=m.role,
                joined_at=m.joined_at,
                groups=sorted(groups.get(u.id, [])),
            )
            for m, u in rows
        ],
    )


@router.delete("/centers/{center_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(user_id: str, access: ManagerAccess, db: DbSession) -> None:
    member = (
        await db.execute(
            select(CenterMember).where(
                CenterMember.center_id == access.center.id,
                CenterMember.user_id == user_id,
                CenterMember.status == "active",
            )
        )
    ).scalar_one_or_none()
    if member is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "A'zo topilmadi")
    if member.role == "owner":
        raise HTTPException(status.HTTP_409_CONFLICT, "Markaz egasini o'chirib bo'lmaydi")
    if member.role == "admin" and not access.is_owner:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Adminni faqat markaz egasi chiqara oladi")
    member.status = "removed"
    cid = access.center.id
    await db.execute(
        GroupStudent.__table__.delete().where(GroupStudent.center_id == cid, GroupStudent.user_id == user_id)
    )
    await db.execute(
        update(CenterGroup)
        .where(CenterGroup.center_id == cid, CenterGroup.teacher_id == user_id)
        .values(teacher_id=None)
    )
    audit(db, access.user.id, "education.member.remove", "center", cid, user_id=user_id)
    await db.commit()


# --------------------------------------------------------------------------
# groups
# --------------------------------------------------------------------------
async def _load_group(db: DbSession, access, group_id: str, *, manage: bool = True) -> CenterGroup:
    """Group of *this* center. A teacher may only touch groups they teach."""
    group = await db.get(CenterGroup, group_id)
    if group is None or group.center_id != access.center.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Guruh topilmadi")
    if not access.is_full_scope and group.teacher_id != access.user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Bu guruh sizga biriktirilmagan")
    return group


async def _check_teacher(db: DbSession, center_id: str, teacher_id: Optional[str]) -> None:
    if teacher_id is None:
        return
    ok = (
        await db.execute(
            select(CenterMember.id).where(
                CenterMember.center_id == center_id,
                CenterMember.user_id == teacher_id,
                CenterMember.role.in_(("teacher", "group_manager", "admin", "owner")),
                CenterMember.status == "active",
            )
        )
    ).first()
    if not ok:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "O'qituvchi shu markaz a'zosi emas")


async def _group_out(db: DbSession, groups: list[CenterGroup]) -> list[GroupOut]:
    ids = [g.id for g in groups]
    counts = dict(
        (
            await db.execute(
                select(GroupStudent.group_id, func.count(GroupStudent.id))
                .where(GroupStudent.group_id.in_(ids))
                .group_by(GroupStudent.group_id)
            )
        ).all()
    ) if ids else {}
    teacher_ids = {g.teacher_id for g in groups if g.teacher_id}
    names = dict(
        (await db.execute(select(User.id, User.name).where(User.id.in_(teacher_ids)))).all()
    ) if teacher_ids else {}
    return [
        GroupOut(
            id=g.id,
            name=g.name,
            description=g.description,
            subject=g.subject,
            teacher_id=g.teacher_id,
            teacher_name=names.get(g.teacher_id),
            status=g.status,
            student_count=counts.get(g.id, 0),
            created_at=g.created_at,
        )
        for g in groups
    ]


@router.get("/centers/{center_id}/groups", response_model=list[GroupOut])
async def list_groups(
    access: StaffAccess, db: DbSession, include_archived: bool = False
) -> list[GroupOut]:
    where = [CenterGroup.center_id == access.center.id]
    if not include_archived:
        where.append(CenterGroup.status == "active")
    if not access.is_full_scope:
        where.append(CenterGroup.teacher_id == access.user.id)
    groups = (await db.execute(select(CenterGroup).where(*where).order_by(CenterGroup.name).limit(500))).scalars().all()
    return await _group_out(db, list(groups))


@router.post("/centers/{center_id}/groups", response_model=GroupOut, status_code=status.HTTP_201_CREATED)
async def create_group(body: GroupIn, access: ManagerAccess, db: DbSession) -> GroupOut:
    await _check_teacher(db, access.center.id, body.teacher_id)
    group = CenterGroup(center_id=access.center.id, **body.model_dump())
    db.add(group)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bunday nomli guruh mavjud") from None
    audit(db, access.user.id, "education.group.create", "group", group.id, name=group.name)
    await db.commit()
    return (await _group_out(db, [group]))[0]


@router.patch("/centers/{center_id}/groups/{group_id}", response_model=GroupOut)
async def update_group(group_id: str, body: GroupUpdate, access: ManagerAccess, db: DbSession) -> GroupOut:
    group = await _load_group(db, access, group_id)
    data = body.model_dump(exclude_unset=True)
    if "teacher_id" in data:
        await _check_teacher(db, access.center.id, data["teacher_id"])
    for field, value in data.items():
        setattr(group, field, value)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bunday nomli guruh mavjud") from None
    audit(db, access.user.id, "education.group.update", "group", group.id, fields=list(data))
    await db.commit()
    return (await _group_out(db, [group]))[0]


@router.get("/centers/{center_id}/groups/{group_id}/students", response_model=list[MemberOut])
async def group_students(group_id: str, access: StaffAccess, db: DbSession) -> list[MemberOut]:
    group = await _load_group(db, access, group_id)
    rows = (
        await db.execute(
            select(User, GroupStudent.added_at)
            .join(GroupStudent, GroupStudent.user_id == User.id)
            .where(GroupStudent.group_id == group.id)
            .order_by(User.name, User.id)
            .limit(1000)
        )
    ).all()
    return [
        MemberOut(
            user_id=u.id,
            name=u.name,
            email_masked=mask_email(u.email),
            avatar_url=u.avatar_url,
            role="student",
            joined_at=added,
            groups=[group.name],
        )
        for u, added in rows
    ]


@router.post("/centers/{center_id}/groups/{group_id}/students", response_model=dict)
async def add_group_students(
    group_id: str, body: GroupStudentsIn, access: StaffAccess, db: DbSession
) -> dict:
    group = await _load_group(db, access, group_id)
    members = set(
        (
            await db.execute(
                select(CenterMember.user_id).where(
                    CenterMember.center_id == access.center.id,
                    CenterMember.role == "student",
                    CenterMember.status == "active",
                    CenterMember.user_id.in_(body.user_ids),
                )
            )
        ).scalars()
    )
    if len(members) != len(set(body.user_ids)):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Hamma tanlanganlar shu markaz o'quvchisi emas")
    existing = set(
        (await db.execute(select(GroupStudent.user_id).where(GroupStudent.group_id == group.id))).scalars()
    )
    added = 0
    for uid in members - existing:
        db.add(GroupStudent(center_id=access.center.id, group_id=group.id, user_id=uid))
        added += 1
    audit(db, access.user.id, "education.group.add_students", "group", group.id, count=added)
    await db.commit()
    return {"added": added}


@router.delete("/centers/{center_id}/groups/{group_id}/students/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_group_student(group_id: str, user_id: str, access: StaffAccess, db: DbSession) -> None:
    group = await _load_group(db, access, group_id)
    await db.execute(
        GroupStudent.__table__.delete().where(
            GroupStudent.group_id == group.id, GroupStudent.user_id == user_id
        )
    )
    audit(db, access.user.id, "education.group.remove_student", "group", group.id, user_id=user_id)
    await db.commit()


@router.post("/centers/{center_id}/groups/{group_id}/students/{user_id}/move", response_model=dict)
async def move_group_student(
    group_id: str, user_id: str, body: MoveStudentIn, access: StaffAccess, db: DbSession
) -> dict:
    source = await _load_group(db, access, group_id)
    target = await _load_group(db, access, body.to_group_id)
    if source.id == target.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Guruhlar bir xil")
    row = (
        await db.execute(
            select(GroupStudent).where(GroupStudent.group_id == source.id, GroupStudent.user_id == user_id)
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "O'quvchi bu guruhda emas")
    already = (
        await db.execute(
            select(GroupStudent.id).where(GroupStudent.group_id == target.id, GroupStudent.user_id == user_id)
        )
    ).first()
    if already:
        await db.delete(row)  # already in the target: moving just leaves the source
    else:
        row.group_id = target.id
    audit(db, access.user.id, "education.group.move_student", "group", target.id, user_id=user_id, source=source.id)
    await db.commit()
    return {"moved": True}


# --------------------------------------------------------------------------
# invitations (center side)
# --------------------------------------------------------------------------
async def _tests_for_group(db: DbSession, center_id: str, group_id: Optional[str]) -> list[CenterTest]:
    """Published tests that a new member of `group_id` (or any student) gets."""
    targets = [(TestAssignment.target_type == "center") & (TestAssignment.target_id == center_id)]
    if group_id:
        targets.append((TestAssignment.target_type == "group") & (TestAssignment.target_id == group_id))
    rows = await db.execute(
        select(CenterTest)
        .join(TestAssignment, TestAssignment.center_test_id == CenterTest.id)
        .where(CenterTest.center_id == center_id, CenterTest.status == "published", or_(*targets))
        .distinct()
        .limit(10)
    )
    return list(rows.scalars().all())


def _test_card(ct: CenterTest, question_count: int) -> dict:
    return {"title": ct.title, "questions": question_count, "minutes": ct.duration_minutes}


async def _question_counts(db: DbSession, tests: list[CenterTest]) -> dict[str, int]:
    from app.models.test import Module, Question

    if not tests:
        return {}
    rows = await db.execute(
        select(CenterTest.id, func.count(Question.id))
        .join(Module, Module.test_id == CenterTest.test_id)
        .join(Question, Question.module_id == Module.id)
        .where(CenterTest.id.in_([t.id for t in tests]))
        .group_by(CenterTest.id)
    )
    return dict(rows.all())


def _invitation_message(center: EducationCenter, group: Optional[CenterGroup], tests, counts, role: str) -> str:
    if role != "student":
        label = {"teacher": "o'qituvchi", "group_manager": "guruh menejeri", "admin": "administrator"}.get(role, role)
        return f"{center.name} sizni {label} sifatida taklif qildi.\n\nTaklifni qabul qilasizmi?"
    head = f"{center.name} sizni {group.name} guruhiga taklif qildi." if group else f"{center.name} sizni o'z markaziga taklif qildi."
    if tests:
        t = tests[0]
        head += (
            f"\n\nSiz uchun {t.title} testi tayinlangan.\n\n"
            f"Savollar: {counts.get(t.id, 0)} ta\nDavomiyligi: {t.duration_minutes} daqiqa"
        )
    return head + "\n\nTaklifni qabul qilasizmi?"


async def _check_invite_scope(db: DbSession, access, role: str, group_id: Optional[str]) -> Optional[CenterGroup]:
    group = None
    if group_id:
        group = await db.get(CenterGroup, group_id)
        if group is None or group.center_id != access.center.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Guruh topilmadi")
    # A teacher may only invite students into a group they teach.
    if not access.is_full_scope and (role != "student" or group is None or group.teacher_id != access.user.id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Faqat o'z guruhingizga o'quvchi taklif qila olasiz")
    if role == "admin" and not access.is_owner:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin taklif qilish faqat markaz egasiga ruxsat")
    return group


@router.get("/centers/{center_id}/users/search", response_model=list[UserSearchOut])
async def search_users(
    request: Request,
    access: StaffAccess,
    db: DbSession,
    q: str = Query(..., min_length=3, max_length=100),
) -> list[UserSearchOut]:
    """Privacy-limited lookup: at least 3 characters, 10 results, masked
    email, and people already in the center are left out."""
    await demo_service.forbid_demo(db, access.user)
    await enforce_rate_limit(request, "edu_search", limit=30, window_seconds=60, key=access.user.id)
    like = f"%{q.strip().lower()}%"
    members = select(CenterMember.user_id).where(
        CenterMember.center_id == access.center.id, CenterMember.status == "active"
    )
    rows = (
        await db.execute(
            select(User)
            .where(
                or_(func.lower(User.name).like(like), func.lower(User.email) == q.strip().lower()),
                User.id.notin_(members),
            )
            .order_by(User.name)
            .limit(10)
        )
    ).scalars().all()
    return [
        UserSearchOut(user_id=u.id, name=u.name, email_masked=mask_email(u.email), avatar_url=u.avatar_url)
        for u in rows
    ]


@router.post("/centers/{center_id}/invitations", response_model=InvitationResultOut, status_code=status.HTTP_201_CREATED)
async def invite_users(
    body: InvitationIn, request: Request, access: StaffAccess, db: DbSession
) -> InvitationResultOut:
    await entitlements.require_writable(db, access)
    await demo_service.forbid_demo(db, access.user)
    await enforce_rate_limit(request, "edu_invite", limit=20, window_seconds=600, key=access.user.id)
    group = await _check_invite_scope(db, access, body.role, body.group_id)
    return await send_invitations(db, access, body.user_ids, body.role, group, body.expires_in_days)


async def send_invitations(db: DbSession, access, raw_user_ids: list[str], role: str, group: Optional[CenterGroup], expires_in_days: int) -> InvitationResultOut:
    """Creates pending invitations (skipping people already in, or already invited) and notifies them."""
    center = access.center
    now = utcnow()

    user_ids = list(dict.fromkeys(raw_user_ids))
    existing_users = set((await db.execute(select(User.id).where(User.id.in_(user_ids)))).scalars())
    members = {
        m.user_id: m
        for m in (
            await db.execute(
                select(CenterMember).where(
                    CenterMember.center_id == center.id,
                    CenterMember.user_id.in_(user_ids),
                    CenterMember.status == "active",
                )
            )
        ).scalars()
    }
    in_group = set()
    if group:
        in_group = set(
            (await db.execute(select(GroupStudent.user_id).where(GroupStudent.group_id == group.id))).scalars()
        )
    pending = {
        i.invited_user_id
        for i in (
            await db.execute(
                select(CenterInvitation).where(
                    CenterInvitation.center_id == center.id,
                    CenterInvitation.invited_user_id.in_(user_ids),
                    CenterInvitation.status == "pending",
                    CenterInvitation.expires_at > now,
                    CenterInvitation.role == role,
                    CenterInvitation.group_id.is_(group.id if group else None)
                    if group is None
                    else CenterInvitation.group_id == group.id,
                )
            )
        ).scalars()
    }

    tests = await _tests_for_group(db, center.id, group.id if group else None)
    counts = await _question_counts(db, tests)
    created: list[str] = []
    skipped = 0
    for uid in user_ids:
        member = members.get(uid)
        already = member is not None and (
            role != "student" or group is None or uid in in_group
        )
        if uid not in existing_users or uid in pending or already:
            skipped += 1
            continue
        inv = CenterInvitation(
            center_id=center.id,
            kind="user",
            invited_user_id=uid,
            role=role,
            group_id=group.id if group else None,
            expires_at=now + timedelta(days=expires_in_days),
            created_by=access.user.id,
        )
        db.add(inv)
        await db.flush()
        notify(
            db,
            uid,
            "center_invitation" if group is None else "group_invitation",
            f"{center.name} sizni taklif qildi",
            _invitation_message(center, group, tests, counts, role),
            related_type="invitation",
            related_id=inv.id,
            action_url=f"/education?invitation={inv.id}",
            params={
                "center": center.name, "role": role, "group": group.name if group else None,
                "test": tests[0].title if tests and role == "student" else None,
                "questions": counts.get(tests[0].id, 0) if tests and role == "student" else None,
                "minutes": tests[0].duration_minutes if tests and role == "student" else None,
            },
        )
        created.append(inv.id)
    audit(db, access.user.id, "education.invite", "center", center.id, created=len(created), skipped=skipped)
    await db.commit()
    return InvitationResultOut(created=len(created), skipped=skipped, invitation_ids=created)


@router.post("/centers/{center_id}/invitations/link", response_model=LinkInvitationOut, status_code=status.HTTP_201_CREATED)
async def create_invite_link(
    body: LinkInvitationIn, request: Request, access: StaffAccess, db: DbSession
) -> LinkInvitationOut:
    await entitlements.require_writable(db, access)
    await demo_service.forbid_demo(db, access.user)
    await enforce_rate_limit(request, "edu_invite_link", limit=10, window_seconds=600, key=access.user.id)
    group = await _check_invite_scope(db, access, body.role, body.group_id)
    token, digest = new_link_token()
    inv = CenterInvitation(
        center_id=access.center.id,
        kind="link",
        token_hash=digest,
        role=body.role,
        group_id=group.id if group else None,
        expires_at=utcnow() + timedelta(days=body.expires_in_days),
        created_by=access.user.id,
    )
    db.add(inv)
    audit(db, access.user.id, "education.invite_link", "center", access.center.id)
    await db.commit()
    return LinkInvitationOut(id=inv.id, token=token, expires_at=inv.expires_at)


async def _invitation_out(db: DbSession, invs: list[CenterInvitation], *, with_tests: bool) -> list[InvitationOut]:
    center_ids = {i.center_id for i in invs}
    centers = {c.id: c for c in (await db.execute(select(EducationCenter).where(EducationCenter.id.in_(center_ids)))).scalars()} if center_ids else {}
    group_ids = {i.group_id for i in invs if i.group_id}
    groups = {g.id: g for g in (await db.execute(select(CenterGroup).where(CenterGroup.id.in_(group_ids)))).scalars()} if group_ids else {}
    user_ids = {i.invited_user_id for i in invs if i.invited_user_id}
    users = dict((await db.execute(select(User.id, User.name).where(User.id.in_(user_ids)))).all()) if user_ids else {}
    now = utcnow()
    out = []
    for i in invs:
        c = centers[i.center_id]
        state = i.status
        if state == "pending" and as_aware(i.expires_at) <= now:
            state = "expired"
        tests: list[dict] = []
        if with_tests and i.role == "student" and state == "pending":
            ts = await _tests_for_group(db, i.center_id, i.group_id)
            counts = await _question_counts(db, ts)
            tests = [_test_card(t, counts.get(t.id, 0)) for t in ts]
        out.append(
            InvitationOut(
                id=i.id,
                center_id=i.center_id,
                center_name=c.name,
                center_logo_url=c.logo_url,
                kind=i.kind,
                role=i.role,
                group_id=i.group_id,
                group_name=groups[i.group_id].name if i.group_id in groups else None,
                invited_user_id=i.invited_user_id,
                invited_user_name=users.get(i.invited_user_id),
                status=state,
                expires_at=i.expires_at,
                created_at=i.created_at,
                tests=tests,
            )
        )
    return out


@router.get("/centers/{center_id}/invitations", response_model=InvitationPage)
async def list_center_invitations(
    access: StaffAccess,
    db: DbSession,
    status_filter: Optional[str] = Query(None, alias="status", pattern="^(pending|accepted|rejected|cancelled|expired)$"),
    limit: int = Query(25, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> InvitationPage:
    where = [CenterInvitation.center_id == access.center.id]
    if not access.is_full_scope:
        where.append(CenterInvitation.created_by == access.user.id)
    now = utcnow()
    if status_filter == "expired":
        where += [CenterInvitation.status == "pending", CenterInvitation.expires_at <= now]
    elif status_filter == "pending":
        where += [CenterInvitation.status == "pending", CenterInvitation.expires_at > now]
    elif status_filter:
        where.append(CenterInvitation.status == status_filter)
    total = (await db.execute(select(func.count(CenterInvitation.id)).where(*where))).scalar_one()
    rows = (
        await db.execute(
            select(CenterInvitation).where(*where).order_by(CenterInvitation.created_at.desc()).offset(offset).limit(limit)
        )
    ).scalars().all()
    return InvitationPage(total=total, limit=limit, offset=offset, items=await _invitation_out(db, list(rows), with_tests=False))


@router.post("/centers/{center_id}/invitations/{invitation_id}/cancel", response_model=dict)
async def cancel_invitation(invitation_id: str, access: StaffAccess, db: DbSession) -> dict:
    inv = await db.get(CenterInvitation, invitation_id)
    if inv is None or inv.center_id != access.center.id or (not access.is_full_scope and inv.created_by != access.user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Taklif topilmadi")
    result = await db.execute(
        update(CenterInvitation)
        .where(CenterInvitation.id == inv.id, CenterInvitation.status == "pending")
        .values(status="cancelled", responded_at=utcnow())
    )
    if result.rowcount == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Taklif allaqachon yakunlangan")
    audit(db, access.user.id, "education.invite_cancel", "invitation", inv.id)
    await db.commit()
    return {"status": "cancelled"}


# --------------------------------------------------------------------------
# invitations (recipient side)
# --------------------------------------------------------------------------
@router.get("/invitations/me", response_model=list[InvitationOut])
async def my_invitations(user: CurrentUser, db: DbSession) -> list[InvitationOut]:
    rows = (
        await db.execute(
            select(CenterInvitation)
            .where(
                CenterInvitation.invited_user_id == user.id,
                CenterInvitation.status == "pending",
                CenterInvitation.expires_at > utcnow(),
            )
            .order_by(CenterInvitation.created_at.desc())
            .limit(50)
        )
    ).scalars().all()
    return await _invitation_out(db, list(rows), with_tests=True)


async def _join_center(db: DbSession, inv: CenterInvitation, user: User) -> bool:
    """Makes `user` a member per the invitation; returns True if they already
    were. Safe to call twice (unique member/group rows)."""
    center = await db.get(EducationCenter, inv.center_id)
    if center is None or center.status != "active":
        raise HTTPException(status.HTTP_409_CONFLICT, "Markaz faol emas")
    member = (
        await db.execute(
            select(CenterMember).where(CenterMember.center_id == center.id, CenterMember.user_id == user.id)
        )
    ).scalar_one_or_none()
    was_member = member is not None and member.status == "active"
    if member is None or member.status != "active":
        await entitlements.check_seat(db, center, inv.role)
        if member is None:
            db.add(CenterMember(center_id=center.id, user_id=user.id, role=inv.role))
        else:
            member.status, member.role = "active", inv.role
    if inv.group_id and inv.role == "student":
        exists = (
            await db.execute(
                select(GroupStudent.id).where(GroupStudent.group_id == inv.group_id, GroupStudent.user_id == user.id)
            )
        ).first()
        if not exists:
            db.add(GroupStudent(center_id=center.id, group_id=inv.group_id, user_id=user.id))
    if inv.group_id and inv.role in ("teacher", "group_manager"):
        await db.execute(
            update(CenterGroup)
            .where(CenterGroup.id == inv.group_id, CenterGroup.teacher_id.is_(None))
            .values(teacher_id=user.id)
        )
    return was_member


async def _accept(db: DbSession, inv: CenterInvitation, user: User) -> AcceptOut:
    if as_aware(inv.expires_at) <= utcnow():
        await db.execute(
            update(CenterInvitation).where(CenterInvitation.id == inv.id, CenterInvitation.status == "pending").values(status="expired")
        )
        await db.commit()
        raise HTTPException(status.HTTP_410_GONE, "Taklif muddati tugagan")
    center_id = inv.center_id  # rollback() expires ORM objects; keep a plain value
    try:
        already = await _join_center(db, inv, user)
        await db.flush()
    except IntegrityError:
        # A concurrent accept created the same member/group row: that is success.
        await db.rollback()
        return AcceptOut(center_id=center_id, status="accepted", already_member=True)
    if inv.kind == "user":
        await db.execute(
            update(CenterInvitation)
            .where(CenterInvitation.id == inv.id, CenterInvitation.status == "pending")
            .values(status="accepted", responded_at=utcnow())
        )
    center = await db.get(EducationCenter, inv.center_id)
    if inv.created_by != user.id:
        notify(
            db, inv.created_by, "invitation_accepted", f"{user.name or 'Foydalanuvchi'} taklifni qabul qildi",
            f"{center.name} markaziga qo'shildi.", related_type="center", related_id=center.id,
            action_url=f"/education/manage/{center.id}/students",
            params={"name": user.name, "center": center.name},
        )
    audit(db, user.id, "education.invite_accept", "invitation", inv.id)
    await db.commit()
    return AcceptOut(center_id=inv.center_id, status="accepted", already_member=already)


async def _my_invitation(db: DbSession, invitation_id: str, user: User) -> CenterInvitation:
    inv = await db.get(CenterInvitation, invitation_id)
    if inv is None or inv.kind != "user" or inv.invited_user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Taklif topilmadi")
    return inv


@router.post("/invitations/{invitation_id}/accept", response_model=AcceptOut)
async def accept_invitation(invitation_id: str, user: CurrentUser, db: DbSession) -> AcceptOut:
    """Idempotent: accepting twice returns the same success. Does not start any test."""
    inv = await _my_invitation(db, invitation_id, user)
    if inv.status == "accepted":
        return AcceptOut(center_id=inv.center_id, status="accepted", already_member=True)
    if inv.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, "Taklif endi amal qilmaydi")
    return await _accept(db, inv, user)


@router.post("/invitations/{invitation_id}/reject", response_model=dict)
async def reject_invitation(invitation_id: str, user: CurrentUser, db: DbSession) -> dict:
    inv = await _my_invitation(db, invitation_id, user)
    if inv.status == "rejected":
        return {"status": "rejected"}
    result = await db.execute(
        update(CenterInvitation)
        .where(CenterInvitation.id == inv.id, CenterInvitation.status == "pending")
        .values(status="rejected", responded_at=utcnow())
    )
    if result.rowcount == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Taklif endi amal qilmaydi")
    audit(db, user.id, "education.invite_reject", "invitation", inv.id)
    await db.commit()
    return {"status": "rejected"}


async def _link_invitation(db: DbSession, token: str) -> CenterInvitation:
    inv = (
        await db.execute(select(CenterInvitation).where(CenterInvitation.token_hash == hash_token(token)))
    ).scalar_one_or_none()
    if inv is None or inv.status != "pending" or as_aware(inv.expires_at) <= utcnow():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Havola yaroqsiz yoki muddati tugagan")
    return inv


@router.get("/invitations/link/{token}", response_model=LinkPreviewOut)
async def preview_link(token: str, request: Request, db: DbSession) -> LinkPreviewOut:
    await enforce_rate_limit(request, "edu_link_preview", limit=30, window_seconds=60)
    inv = await _link_invitation(db, token)
    center = await db.get(EducationCenter, inv.center_id)
    group = await db.get(CenterGroup, inv.group_id) if inv.group_id else None
    if center is None or center.status != "active":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Havola yaroqsiz yoki muddati tugagan")
    return LinkPreviewOut(
        center_name=center.name,
        center_logo_url=center.logo_url,
        group_name=group.name if group else None,
        role=inv.role,
        expires_at=inv.expires_at,
    )


@router.post("/invitations/link/{token}/accept", response_model=AcceptOut)
async def accept_link(token: str, request: Request, user: CurrentUser, db: DbSession) -> AcceptOut:
    await enforce_rate_limit(request, "edu_link_accept", limit=10, window_seconds=600, key=user.id)
    inv = await _link_invitation(db, token)
    return await _accept(db, inv, user)
