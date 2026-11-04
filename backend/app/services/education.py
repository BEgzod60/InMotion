"""Education-center access control and shared helpers.

Permission model (enforced here, on the backend, for every center route):

* Super Admin (`User.role == "admin"`) is treated as an owner of every center.
* A center member has exactly one role per center:
  owner | admin | teacher | group_manager | student.
  - owner: everything, incl. settings, billing and promoting admins.
  - admin: the whole center (groups, members, tests, exams, results) but not
    settings/billing and cannot remove the owner or other admins.
  - teacher: tests/exams plus their own groups only.
  - group_manager: their own groups only (students, announcements, results);
    cannot create tests or exams.
* A user who is not an active member of a center gets **404** for it, so the
  response never reveals which centers exist.
* Teachers and group managers act only on groups where `CenterGroup.teacher_id`
  is them, and see only students of those groups.
"""

import hashlib
import secrets
from dataclasses import dataclass
from typing import Annotated, Optional

from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import CurrentUser, DbSession
from app.models.audit_log import AuditLog
from app.models.education import (
    CenterGroup,
    CenterMember,
    CenterTest,
    EducationCenter,
    GroupStudent,
    TestAssignment,
)
from app.models.user import User

ROLES = ("owner", "admin", "teacher", "group_manager", "student")
STAFF = ("owner", "admin", "teacher", "group_manager")
MANAGERS = ("owner", "admin")  # see and manage the whole center
CONTENT = ("owner", "admin", "teacher")  # may create tests and exams
STAFF_ROLES_INVITABLE = ("admin", "teacher", "group_manager")


@dataclass
class CenterAccess:
    center: EducationCenter
    user: User
    role: str  # see ROLES ("owner" also for the Super Admin)
    is_super_admin: bool = False

    @property
    def is_owner(self) -> bool:
        return self.role == "owner"

    @property
    def is_full_scope(self) -> bool:
        """Sees and manages every group/student/test of the center."""
        return self.role in MANAGERS


async def load_access(db: AsyncSession, center_id: str, user: User) -> CenterAccess:
    center = await db.get(EducationCenter, center_id)
    if user.role == "admin" and center is not None:
        return CenterAccess(center, user, "owner", True)
    member = None
    if center is not None:
        member = (
            await db.execute(
                select(CenterMember).where(
                    CenterMember.center_id == center_id,
                    CenterMember.user_id == user.id,
                    CenterMember.status == "active",
                )
            )
        ).scalar_one_or_none()
    if center is None or member is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Markaz topilmadi")
    if center.status != "active":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Markaz bloklangan")
    return CenterAccess(center, user, member.role)


def center_access(*roles: str):
    """Dependency factory: `Depends(center_access("owner", "teacher"))`."""

    async def _dep(center_id: str, user: CurrentUser, db: DbSession) -> CenterAccess:
        access = await load_access(db, center_id, user)
        if access.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Ruxsat yo'q")
        return access

    return _dep


AnyMember = Annotated[CenterAccess, Depends(center_access(*ROLES))]
StaffAccess = Annotated[CenterAccess, Depends(center_access(*STAFF))]
ManagerAccess = Annotated[CenterAccess, Depends(center_access(*MANAGERS))]
ContentAccess = Annotated[CenterAccess, Depends(center_access(*CONTENT))]
OwnerAccess = Annotated[CenterAccess, Depends(center_access("owner"))]
StudentAccess = Annotated[CenterAccess, Depends(center_access("student"))]


def audit(db: AsyncSession, actor_id: str, action: str, target_type: str, target_id: str, **after) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            before={},
            after=after,
        )
    )


def new_link_token() -> tuple[str, str]:
    """(plain token for the URL, sha256 hex stored in the DB)."""
    token = secrets.token_urlsafe(32)
    return token, hash_token(token)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def mask_email(email: Optional[str]) -> str:
    if not email or "@" not in email:
        return ""
    local, domain = email.split("@", 1)
    return f"{local[:1]}***@{domain}"


async def teacher_group_ids(db: AsyncSession, center_id: str, user_id: str) -> list[str]:
    rows = await db.execute(
        select(CenterGroup.id).where(
            CenterGroup.center_id == center_id, CenterGroup.teacher_id == user_id
        )
    )
    return list(rows.scalars().all())


async def visible_student_ids(db: AsyncSession, access: CenterAccess) -> Optional[set[str]]:
    """Students whose data this actor may see. None means "everyone"."""
    if access.is_full_scope:
        return None
    group_ids = await teacher_group_ids(db, access.center.id, access.user.id)
    if not group_ids:
        return set()
    rows = await db.execute(
        select(GroupStudent.user_id).where(
            GroupStudent.center_id == access.center.id, GroupStudent.group_id.in_(group_ids)
        )
    )
    return set(rows.scalars().all())


async def assigned_user_ids(db: AsyncSession, ct: CenterTest) -> set[str]:
    """Every active student the test is assigned to (directly, via a group, or
    center-wide)."""
    assignments = (
        await db.execute(select(TestAssignment).where(TestAssignment.center_test_id == ct.id))
    ).scalars().all()
    ids: set[str] = set()
    group_ids: list[str] = []
    whole_center = False
    for a in assignments:
        if a.target_type == "user":
            ids.add(a.target_id)
        elif a.target_type == "group":
            group_ids.append(a.target_id)
        else:
            whole_center = True
    if group_ids:
        ids |= set(
            (
                await db.execute(
                    select(GroupStudent.user_id).where(
                        GroupStudent.center_id == ct.center_id, GroupStudent.group_id.in_(group_ids)
                    )
                )
            ).scalars()
        )
    if whole_center:
        ids |= set(await active_student_ids(db, ct.center_id))
    # Only people who are still active students count.
    active = set(await active_student_ids(db, ct.center_id))
    return ids & active


async def active_student_ids(db: AsyncSession, center_id: str) -> list[str]:
    rows = await db.execute(
        select(CenterMember.user_id).where(
            CenterMember.center_id == center_id,
            CenterMember.role == "student",
            CenterMember.status == "active",
        )
    )
    return list(rows.scalars().all())


async def is_assigned(db: AsyncSession, ct: CenterTest, user_id: str) -> bool:
    """Is `user_id` (an active student of the center) a target of the test?"""
    my_groups = select(GroupStudent.group_id).where(
        GroupStudent.center_id == ct.center_id, GroupStudent.user_id == user_id
    )
    row = (
        await db.execute(
            select(TestAssignment.id)
            .where(
                TestAssignment.center_test_id == ct.id,
                (
                    ((TestAssignment.target_type == "user") & (TestAssignment.target_id == user_id))
                    | ((TestAssignment.target_type == "center") & (TestAssignment.target_id == ct.center_id))
                    | ((TestAssignment.target_type == "group") & TestAssignment.target_id.in_(my_groups))
                ),
            )
            .limit(1)
        )
    ).first()
    return row is not None
