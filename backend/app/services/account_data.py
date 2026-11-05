"""Self-service data rights: export everything we hold about a user, and
delete (anonymise) the account.

Deletion design
---------------
The `users` row is kept but scrubbed (name, e-mail, phone, avatar, referrer
removed; role becomes "deleted"). Keeping the row preserves foreign-key
integrity and lets centres keep anonymous aggregate results. Everything that
identifies the person or lets them sign in or be contacted is deleted:
sign-in identities, sessions, notifications, guardian links/preferences/
deliveries, centre memberships and invitations, reviews, enrolments.

Deliberately NOT deleted: payment and subscription records (financial
retention), the audit log, and the content of past test attempts, which stay
attached to the now-anonymous row. Whether that retention is lawful for a
given case is a question for the privacy policy (docs/LEGAL-PRIVACY.md).
"""

from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import delete, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.attempt import Answer, Attempt, ModuleSession
from app.models.catalog import CourseEnrollment
from app.models.education import (
    CenterAttempt,
    CenterGroup,
    CenterInvitation,
    CenterMember,
    EducationCenter,
    GroupStudent,
    GuardianDelivery,
    GuardianInvite,
    GuardianLink,
    GuardianPreference,
)
from app.models.event import Event
from app.models.link_token import LinkToken
from app.models.notification import Notification
from app.models.payment import Payment, Subscription
from app.models.points import PointsLedger
from app.models.review import Review
from app.models.telegram_login import TelegramLoginRequest
from app.models.user import AuthIdentity, Session, User
from app.services.education import audit

DELETED_ROLE = "deleted"
DELETED_NAME = "Deleted account"
# Staff accounts cannot self-delete: removing the last admin would lock the platform.
PROTECTED_ROLES = {"admin", "content_editor"}

# Columns that are secrets or hashes: never exported.
_SECRET_COLUMNS = {"refresh_token_hash", "token_hash", "token", "raw_profile"}


def _plain(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    return value


def _row(obj: Any) -> dict:
    return {
        c.key: _plain(getattr(obj, c.key))
        for c in obj.__mapper__.column_attrs
        if c.key not in _SECRET_COLUMNS
    }


async def _rows(db: AsyncSession, model: Any, *conditions: Any) -> list[dict]:
    return [_row(o) for o in (await db.execute(select(model).where(*conditions))).scalars()]


async def export_user_data(db: AsyncSession, user: User) -> dict:
    uid = user.id
    identities = [
        {"provider": i.provider, "username": i.username, "linked_at": _plain(i.linked_at)}
        for i in (await db.execute(select(AuthIdentity).where(AuthIdentity.user_id == uid))).scalars()
    ]
    attempts = (await db.execute(select(Attempt.id).where(Attempt.user_id == uid))).scalars().all()
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "profile": _row(user),
        "sign_in_methods": identities,
        "sat_attempts": await _rows(db, Attempt, Attempt.user_id == uid),
        "sat_module_sessions": await _rows(db, ModuleSession, ModuleSession.attempt_id.in_(attempts)) if attempts else [],
        "sat_answers": await _rows(db, Answer, Answer.attempt_id.in_(attempts)) if attempts else [],
        "centre_memberships": await _rows(db, CenterMember, CenterMember.user_id == uid),
        "centre_groups_joined": await _rows(db, GroupStudent, GroupStudent.user_id == uid),
        "centre_test_attempts": await _rows(db, CenterAttempt, CenterAttempt.user_id == uid),
        "centre_invitations": await _rows(db, CenterInvitation, CenterInvitation.invited_user_id == uid),
        "guardian_links": await _rows(
            db, GuardianLink, or_(GuardianLink.guardian_id == uid, GuardianLink.student_id == uid)
        ),
        "guardian_preferences": await _rows(db, GuardianPreference, GuardianPreference.user_id == uid),
        "notifications": await _rows(db, Notification, Notification.user_id == uid),
        "points": await _rows(db, PointsLedger, PointsLedger.user_id == uid),
        "reviews": await _rows(db, Review, Review.user_id == uid),
        "course_enrollments": await _rows(db, CourseEnrollment, CourseEnrollment.user_id == uid),
        "payments": await _rows(db, Payment, Payment.user_id == uid),
        "subscriptions": await _rows(db, Subscription, Subscription.user_id == uid),
    }


async def deletion_blockers(db: AsyncSession, user: User) -> list[str]:
    """Reasons the account cannot be deleted yet (machine codes)."""
    blockers: list[str] = []
    if user.role in PROTECTED_ROLES:
        blockers.append("staff_account")
    owns_active = (
        await db.execute(
            select(CenterMember.id)
            .join(EducationCenter, EducationCenter.id == CenterMember.center_id)
            .where(
                CenterMember.user_id == user.id,
                CenterMember.role == "owner",
                CenterMember.status == "active",
                EducationCenter.status == "active",
            )
            .limit(1)
        )
    ).first()
    if owns_active:
        blockers.append("owns_active_center")
    return blockers


async def _delete_where(db: AsyncSession, model: Any, *conditions: Any) -> None:
    await db.execute(delete(model).where(*conditions))


async def delete_account(db: AsyncSession, user: User) -> None:
    """Anonymise the user. Caller commits."""
    blockers = await deletion_blockers(db, user)
    if blockers:
        messages = {
            "staff_account": "Admin akkauntini o'zi o'chira olmaydi. Boshqa admindan so'rang.",
            "owns_active_center": "Siz faol markaz egasisiz. Avval markazni yoping yoki egalikni topshiring.",
        }
        raise HTTPException(status.HTTP_409_CONFLICT, messages[blockers[0]])

    uid = user.id
    audit(db, uid, "account.delete", "user", uid)

    # Sign-in and contact channels.
    await _delete_where(db, AuthIdentity, AuthIdentity.user_id == uid)
    await _delete_where(db, Session, Session.user_id == uid)
    await _delete_where(db, LinkToken, LinkToken.user_id == uid)
    await _delete_where(db, TelegramLoginRequest, TelegramLoginRequest.user_id == uid)
    await _delete_where(db, Notification, Notification.user_id == uid)

    # Parent portal, both directions.
    await _delete_where(db, GuardianDelivery, or_(GuardianDelivery.guardian_id == uid, GuardianDelivery.student_id == uid))
    await _delete_where(db, GuardianInvite, or_(GuardianInvite.student_id == uid, GuardianInvite.created_by == uid, GuardianInvite.used_by == uid))
    await _delete_where(db, GuardianLink, or_(GuardianLink.guardian_id == uid, GuardianLink.student_id == uid))
    await _delete_where(db, GuardianPreference, GuardianPreference.user_id == uid)

    # Centre membership: leave every centre. Results stay with the centre, anonymised.
    await _delete_where(db, GroupStudent, GroupStudent.user_id == uid)
    await _delete_where(db, CenterMember, CenterMember.user_id == uid)
    await _delete_where(db, CenterInvitation, CenterInvitation.invited_user_id == uid)
    await db.execute(update(CenterGroup).where(CenterGroup.teacher_id == uid).values(teacher_id=None))

    # Public / learning traces that identify the person.
    await _delete_where(db, Review, Review.user_id == uid)
    await _delete_where(db, CourseEnrollment, CourseEnrollment.user_id == uid)
    await db.execute(update(Event).where(Event.user_id == uid).values(user_id=None))

    user.name = DELETED_NAME
    user.email = None
    user.phone = None
    user.phone_verified = False
    user.avatar_url = None
    user.referred_by_teacher_id = None
    user.telegram_notifications = False
    user.role = DELETED_ROLE
