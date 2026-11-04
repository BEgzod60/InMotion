"""Live-exam helpers shared by the API and the background worker."""

from datetime import timedelta
from typing import Optional

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.time import TASHKENT, as_aware, utcnow
from app.models.education import (
    CenterAttempt,
    CenterExam,
    CenterTest,
    ExamParticipant,
    GroupStudent,
)
from app.models.user import AuthIdentity, User
from app.services.education import active_student_ids
from app.services import parent_notifications
from app.services.notification_text import render_notification
from app.services.notifications import notify

SOON_WINDOW = timedelta(minutes=15)


def phase_of(exam: CenterExam, now=None) -> str:
    now = now or utcnow()
    if exam.status == "cancelled":
        return "cancelled"
    if now < as_aware(exam.start_at):
        return "upcoming"
    return "live" if now < as_aware(exam.end_at) else "ended"


async def resolve_participants(db: AsyncSession, center_id: str, group_ids: Optional[list[str]]) -> set[str]:
    active = set(await active_student_ids(db, center_id))
    if group_ids is None:
        return active
    rows = await db.execute(
        select(GroupStudent.user_id).where(GroupStudent.center_id == center_id, GroupStudent.group_id.in_(group_ids))
    )
    return set(rows.scalars()) & active


async def finalize_expired(db: AsyncSession, exam: CenterExam) -> int:
    """Scores attempts of this exam whose deadline has passed (nobody pressed submit)."""
    from app.api.v1.endpoints.education_tests import _finalize  # local import: avoids a cycle

    ct = await db.get(CenterTest, exam.center_test_id)
    stale = (
        await db.execute(
            select(CenterAttempt).where(
                CenterAttempt.exam_id == exam.id,
                CenterAttempt.status == "in_progress",
                CenterAttempt.deadline <= utcnow(),
            )
        )
    ).scalars().all()
    done = 0
    for attempt in stale:
        if await _finalize(db, attempt, ct):  # type: ignore[arg-type]
            done += 1
    return done


async def _claim(db: AsyncSession, exam_id: str, column) -> bool:
    """Sets a notified_* flag exactly once (several workers may run at the same time)."""
    result = await db.execute(
        update(CenterExam).where(CenterExam.id == exam_id, column.is_(None)).values({column.key: utcnow()})
    )
    await db.commit()
    return result.rowcount == 1


async def housekeeping(db: AsyncSession) -> dict:
    """Runs every minute from the worker: 'starting soon' reminders, closes
    finished exams (auto-scoring unsent attempts) and tells everyone."""
    now = utcnow()
    soon = ended = 0
    exams = (await db.execute(select(CenterExam).where(CenterExam.status == "scheduled"))).scalars().all()
    for exam in exams:
        exam_id, center_id, title, test_id = exam.id, exam.center_id, exam.title, exam.center_test_id
        start, end = as_aware(exam.start_at), as_aware(exam.end_at)
        members = select(ExamParticipant.user_id).where(ExamParticipant.exam_id == exam_id)

        if exam.notified_soon_at is None and start - SOON_WINDOW <= now < end and await _claim(db, exam_id, CenterExam.notified_soon_at):
            for uid in (await db.execute(members)).scalars().all():
                notify(db, uid, "exam_starting_soon", f"Imtihon tez orada: {title}",
                       f"{title} imtihoni {start.astimezone(TASHKENT).strftime('%H:%M')} da boshlanadi.",
                       related_type="exam", related_id=exam_id, action_url=f"/education/{center_id}",
                       params={"title": title, "time": start.astimezone(TASHKENT).strftime('%H:%M')})
                await parent_notifications.safe_emit(
                    db, "exam_reminder", uid, center_id=center_id, object_id=exam_id,
                    params={"title": title, "time": start.astimezone(TASHKENT).strftime('%H:%M')},
                )
            soon += 1

        if exam.notified_end_at is None and now >= end:
            await finalize_expired(db, exam)
            if await _claim(db, exam_id, CenterExam.notified_end_at):
                ct = await db.get(CenterTest, test_id)
                for uid in (await db.execute(members)).scalars().all():
                    attempt = (
                        await db.execute(select(CenterAttempt).where(CenterAttempt.exam_id == exam_id, CenterAttempt.user_id == uid))
                    ).scalars().first()
                    text = f"{title} imtihoni yakunlandi."
                    if attempt and attempt.status == "submitted" and ct and ct.show_results:
                        text += f" Natijangiz: {attempt.percentage}%."
                    elif attempt is None:
                        text += " Siz imtihonda qatnashmadingiz."
                    shown = bool(attempt and attempt.status == "submitted" and ct and ct.show_results)
                    notify(db, uid, "exam_finished", f"Imtihon yakunlandi: {title}", text,
                           params={"title": title, "percentage": attempt.percentage if shown else None, "missed": attempt is None},
                           related_type="exam", related_id=exam_id,
                           action_url=f"/education/{center_id}/result/{attempt.id}" if attempt and attempt.status == "submitted" else f"/education/{center_id}")
                creator = exam.created_by
                notify(db, creator, "exam_finished", f"Natijalar tayyor: {title}",
                       "Imtihon yakunlandi, natijalar avtomatik hisoblandi.",
                       related_type="exam", related_id=exam_id, action_url=f"/education/manage/{center_id}/exams/{exam_id}",
                       params={"title": title, "kind": "results_ready"})
                ended += 1
        await db.commit()
    return {"soon": soon, "ended": ended}


async def deliver_telegram(db: AsyncSession, send) -> int:
    """Copies fresh notifications to Telegram for users who opted in and have a
    linked Telegram account. `send(chat_id, text)` is injected (and mocked in tests)."""
    cutoff = utcnow() - timedelta(days=1)
    from app.models.notification import Notification

    rows = (
        await db.execute(
            select(Notification, AuthIdentity.provider_user_id, User.language)
            .join(User, User.id == Notification.user_id)
            .join(AuthIdentity, (AuthIdentity.user_id == User.id) & (AuthIdentity.provider == "telegram"))
            .where(
                Notification.telegram_sent_at.is_(None),
                Notification.created_at >= cutoff,
                User.telegram_notifications.is_(True),
                # parent_* items go through their own opt-in queue (parent_notifications)
                Notification.type.notlike("parent\\_%", escape="\\"),
            )
            .limit(200)
        )
    ).all()
    sent = 0
    for n, chat_id, lang in rows:
        # Claim first so overlapping runs never double-send.
        claimed = await db.execute(
            update(Notification).where(Notification.id == n.id, Notification.telegram_sent_at.is_(None)).values(telegram_sent_at=utcnow())
        )
        await db.commit()
        if claimed.rowcount != 1:
            continue
        title, message = render_notification(n.type, n.params, lang or "uz", n.title, n.message)
        if await send(chat_id, f"{title}\n\n{message}"):
            sent += 1
        else:  # leave it for the next run (until the 24h cutoff)
            await db.execute(update(Notification).where(Notification.id == n.id).values(telegram_sent_at=None))
            await db.commit()
    return sent


