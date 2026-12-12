"""Parent notifications: portal feed + opt-in Telegram queue + weekly reports.

* `emit()` is called from the place where something happens (attempt closed,
  exam announced, ...) inside the caller's transaction. It writes the in-app
  notification for every *active* guardian link and, for guardians who opted
  in and linked the bot, queues a Telegram delivery (idempotent by key).
* `deliver_due()` is the worker: claims queued rows, sends, retries with
  exponential backoff, gives up after MAX_ATTEMPTS, never messages someone who
  opted out in the meantime and caps messages per guardian per hour.
* Telegram messages carry no scores unless the guardian chose `include_scores`;
  details live behind the authenticated portal link.
"""

import logging
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Awaitable, Callable, Optional

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.time import TASHKENT, as_aware, utcnow
from app.models.education import (
    CenterAttempt,
    CenterTest,
    EducationCenter,
    GuardianDelivery,
    GuardianLink,
    GuardianPreference,
)
from app.models.notification import Notification
from app.models.user import AuthIdentity, User
from app.services import entitlements
from app.services import guardians as g
from app.services.notifications import notify

logger = logging.getLogger("inmotion.parent_notifications")

EVENT_CATEGORY = {
    "exam_scheduled": "exams",
    "exam_reminder": "exams",
    "test_completed": "results",
    "result_published": "results",
    "announcement": "announcements",
    "weekly_report": "reports",
}
CATEGORY_FLAG = {"exams": "notify_exams", "results": "notify_results", "announcements": "notify_announcements"}

MAX_ATTEMPTS = 5
BACKOFF_SECONDS = (60, 300, 1800, 7200, 21600)  # 1m, 5m, 30m, 2h, 6h
HOURLY_CAP = 20  # Telegram messages per guardian per hour
STALE_AFTER = timedelta(hours=24)
BATCH = 50


class PermanentDeliveryError(Exception):
    """Telegram will never accept this chat (bot blocked, chat gone)."""


class NotConfigured(Exception):
    """No bot token on this server: keep the message, try again later."""


class RetryAfter(Exception):
    def __init__(self, seconds: int):
        self.seconds = seconds


# ---------------------------------------------------------------- preferences
async def prefs_of(db: AsyncSession, user_id: str) -> GuardianPreference:
    """The guardian's row, or an unsaved one with the defaults (everything outgoing off)."""
    row = await db.get(GuardianPreference, user_id)
    if row is None:
        row = GuardianPreference(
            user_id=user_id, telegram_enabled=False, include_scores=False, notify_exams=True,
            notify_results=True, notify_announcements=True, weekly_report="off",
        )
    return row


async def telegram_chat_id(db: AsyncSession, user_id: str) -> Optional[str]:
    return (
        await db.execute(
            select(AuthIdentity.provider_user_id).where(AuthIdentity.user_id == user_id, AuthIdentity.provider == "telegram").limit(1)
        )
    ).scalar_one_or_none()


def _first(name: Optional[str]) -> str:
    return (name or "").split(" ")[0] or "—"


def portal_link(path: str) -> str:
    return get_settings().frontend_origin.rstrip("/") + path


# ---------------------------------------------------------------- emit
async def emit(
    db: AsyncSession, event: str, student_id: str, *, center_id: Optional[str], object_id: str, params: dict
) -> int:
    """Queues `event` for every active guardian of `student_id`. Does not commit.
    Returns how many guardians were notified. Safe to call twice for the same
    `object_id`: the Telegram queue is idempotent (the portal feed is guarded by the caller)."""
    category = EVENT_CATEGORY[event]
    center = await db.get(EducationCenter, center_id) if center_id else None
    if center is not None and not (await entitlements.load_entitlements(db, center)).has("parent_notifications"):
        return 0
    student = await db.get(User, student_id)
    if student is None:
        return 0
    stmt = select(GuardianLink).where(GuardianLink.student_id == student_id, GuardianLink.status == "active")
    if center_id:
        stmt = stmt.where((GuardianLink.center_id.is_(None)) | (GuardianLink.center_id == center_id))
    links = (await db.execute(stmt)).scalars().all()
    sent = 0
    for link in links:
        prefs = await prefs_of(db, link.guardian_id)
        flag = CATEGORY_FLAG.get(category)
        if flag and not getattr(prefs, flag):
            continue
        data = {**params, "child": _first(student.name), "center": center.name if center else params.get("center")}
        dedupe = f"{event}:{link.guardian_id}:{student_id}:{object_id}"
        notify(
            db, link.guardian_id, f"parent_{event}", "Ta'lim hisoboti", "",
            related_type="student", related_id=student_id, action_url=f"/parent/children/{student_id}", params=data,
        )
        sent += 1
        if prefs.telegram_enabled and await telegram_chat_id(db, link.guardian_id):
            await _enqueue(db, link.guardian_id, student_id, event, dedupe, data)
    return sent


async def _enqueue(db: AsyncSession, guardian_id: str, student_id: str, event: str, dedupe: str, data: dict) -> None:
    if (await db.execute(select(GuardianDelivery.id).where(GuardianDelivery.dedupe_key == dedupe))).first():
        return
    try:
        async with db.begin_nested():
            db.add(GuardianDelivery(guardian_id=guardian_id, student_id=student_id, event=event, dedupe_key=dedupe, params=data,
                                    next_attempt_at=utcnow()))
    except IntegrityError:  # a concurrent caller queued it first: exactly what idempotency means
        logger.info("parent delivery %s already queued", dedupe)


async def safe_emit(db: AsyncSession, event: str, student_id: str, **kw) -> int:
    """`emit` that can never break the caller (scoring, announcing): a failure
    rolls back only its own savepoint and is logged."""
    try:
        async with db.begin_nested():
            return await emit(db, event, student_id, **kw)
    except Exception:  # noqa: BLE001
        logger.exception("parent notification %s for %s failed", event, student_id)
        return 0


async def emit_attempt_closed(db: AsyncSession, attempt: CenterAttempt, ct: CenterTest, percentage: Optional[float]) -> int:
    """An attempt was just scored. One message per attempt, whichever way it was closed."""
    released = bool(ct.show_results) and percentage is not None
    when = as_aware(attempt.submitted_at or utcnow()).astimezone(TASHKENT).strftime("%d.%m.%Y")
    return await safe_emit(
        db, "result_published" if released else "test_completed", attempt.user_id, center_id=ct.center_id, object_id=attempt.id,
        params={"title": ct.title, "subject": ct.subject, "date": when, "percentage": percentage if released else None},
    )


# ---------------------------------------------------------------- Telegram text
_HEADER = {"uz": "InMotion — Ta'lim hisoboti", "en": "InMotion — Education report", "ru": "InMotion — Отчёт об обучении"}
_FOOTER = {
    "uz": "Batafsil ma'lumotni InMotion Ota-ona kabinetida ko'rishingiz mumkin:\n{link}\n\nXabarlarni to'xtatish: /parent_off",
    "en": "You can see the details in the InMotion Parent portal:\n{link}\n\nTo stop these messages: /parent_off",
    "ru": "Подробности — в кабинете родителя InMotion:\n{link}\n\nЧтобы отключить сообщения: /parent_off",
}
_BODY = {
    "exam_scheduled": {
        "uz": "{child} uchun yangi mock imtihon rejalashtirildi.\n\nMarkaz: {center}\nImtihon: {title}\nBoshlanishi: {date}",
        "en": "A new mock exam was scheduled for {child}.\n\nCenter: {center}\nExam: {title}\nStarts: {date}",
        "ru": "Для {child} запланирован новый пробный экзамен.\n\nЦентр: {center}\nЭкзамен: {title}\nНачало: {date}",
    },
    "exam_reminder": {
        "uz": "{child}ning imtihoni tez orada boshlanadi.\n\nImtihon: {title}\nBoshlanishi: {time}",
        "en": "{child}'s exam starts soon.\n\nExam: {title}\nStarts: {time}",
        "ru": "Скоро начнётся экзамен у {child}.\n\nЭкзамен: {title}\nНачало: {time}",
    },
    "test_completed": {
        "uz": "{child} test topshirdi.\n\nTest: {title}\nMarkaz: {center}\nSana: {date}",
        "en": "{child} completed a test.\n\nTest: {title}\nCenter: {center}\nDate: {date}",
        "ru": "{child} прошёл(а) тест.\n\nТест: {title}\nЦентр: {center}\nДата: {date}",
    },
    "result_published": {
        "uz": "Farzandingizning yangi mock test natijasi tayyor.\n\nFarzand: {child}\nFan: {subject}\nSana: {date}",
        "en": "Your child's new mock test result is ready.\n\nChild: {child}\nSubject: {subject}\nDate: {date}",
        "ru": "Готов новый результат пробного теста вашего ребёнка.\n\nРебёнок: {child}\nПредмет: {subject}\nДата: {date}",
    },
    "announcement": {
        "uz": "{center} yangi e'lon yubordi ({child} uchun).",
        "en": "{center} posted a new announcement (for {child}).",
        "ru": "{center} опубликовал(а) новое объявление (для {child}).",
    },
    "weekly_report": {
        "uz": "Ta'lim hisoboti tayyor.\n\nDavr: {period}",
        "en": "Your education report is ready.\n\nPeriod: {period}",
        "ru": "Отчёт об обучении готов.\n\nПериод: {period}",
    },
}
_SCORE = {"uz": "Natija: {percentage}%", "en": "Score: {percentage}%", "ru": "Результат: {percentage}%"}


def render_telegram(event: str, params: dict, lang: str, include_scores: bool, student_id: str) -> str:
    lang = lang if lang in _HEADER else "uz"
    data = {k: ("—" if v in (None, "") else v) for k, v in params.items()}
    data.setdefault("subject", data.get("title", "—"))
    if data.get("subject") == "—":
        data["subject"] = data.get("title", "—")
    body = _BODY[event][lang].format_map({**{"child": "—", "center": "—", "title": "—", "date": "—", "time": "—", "period": "—"}, **data})
    if event == "result_published" and include_scores and params.get("percentage") is not None:
        body += "\n" + _SCORE[lang].format(percentage=params["percentage"])
    path = "/parent/reports" if event == "weekly_report" else f"/parent/children/{student_id}"
    return f"{_HEADER[lang]}\n\n{body}\n\n{_FOOTER[lang].format(link=portal_link(path))}"


# ---------------------------------------------------------------- delivery worker
Sender = Callable[[str, str], Awaitable[object]]


def backoff(attempts: int) -> timedelta:
    return timedelta(seconds=BACKOFF_SECONDS[min(attempts, len(BACKOFF_SECONDS)) - 1])


async def deliver_due(db: AsyncSession, send: Sender, now: Optional[datetime] = None) -> dict:
    """One worker pass. `send(chat_id, text)` returns normally on success, or
    raises PermanentDeliveryError / NotConfigured / RetryAfter / anything else (= retry)."""
    now = now or utcnow()
    stats = {"sent": 0, "retry": 0, "failed": 0, "skipped": 0, "deferred": 0}
    due = (
        await db.execute(
            select(GuardianDelivery.id)
            .where(GuardianDelivery.status == "queued", GuardianDelivery.next_attempt_at <= now)
            .order_by(GuardianDelivery.next_attempt_at)
            .limit(BATCH)
        )
    ).scalars().all()
    for delivery_id in due:
        claimed = await db.execute(
            update(GuardianDelivery).where(GuardianDelivery.id == delivery_id, GuardianDelivery.status == "queued").values(status="sending")
        )
        await db.commit()
        if claimed.rowcount != 1:  # another worker took it
            continue
        d = await db.get(GuardianDelivery, delivery_id)
        outcome = await _attempt(db, d, send, now)
        stats[outcome] += 1
    return stats


async def _finish(db: AsyncSession, d: GuardianDelivery, status: str, error: Optional[str] = None, *, retry_at: Optional[datetime] = None,
                  count_attempt: bool = False) -> None:
    d.status, d.last_error = status, (error or None) and error[:255]
    if count_attempt:
        d.attempts += 1
    if retry_at is not None:
        d.next_attempt_at = retry_at
    if status == "sent":
        d.sent_at = utcnow()
    await db.commit()


async def _attempt(db: AsyncSession, d: GuardianDelivery, send: Sender, now: datetime) -> str:
    prefs = await prefs_of(db, d.guardian_id)
    chat_id = await telegram_chat_id(db, d.guardian_id)
    if as_aware(d.created_at) < now - STALE_AFTER:
        await _finish(db, d, "skipped", "expired before it could be sent")
        return "skipped"
    if not prefs.telegram_enabled or not chat_id:  # opted out (or unlinked) while queued
        await _finish(db, d, "skipped", "guardian opted out")
        return "skipped"
    sent_last_hour = (
        await db.execute(
            select(func.count(GuardianDelivery.id)).where(
                GuardianDelivery.guardian_id == d.guardian_id, GuardianDelivery.status == "sent",
                GuardianDelivery.sent_at > now - timedelta(hours=1),
            )
        )
    ).scalar_one()
    if sent_last_hour >= HOURLY_CAP:  # rate limit: wait, do not burn an attempt
        await _finish(db, d, "queued", "hourly cap", retry_at=now + timedelta(minutes=10))
        return "deferred"
    guardian = await db.get(User, d.guardian_id)
    text = render_telegram(d.event, d.params, (guardian.language if guardian else "uz"), prefs.include_scores, d.student_id)
    try:
        await send(chat_id, text)
    except PermanentDeliveryError as exc:
        prefs.telegram_enabled = False  # stop trying a chat that will never work
        if await db.get(GuardianPreference, d.guardian_id) is None:
            db.add(prefs)
        notify(db, d.guardian_id, "parent_telegram_off", "Telegram uzildi", "", related_type="student", related_id=d.student_id,
               action_url="/parent/settings", params={})
        await _finish(db, d, "failed", f"permanent: {exc}", count_attempt=True)
        return "failed"
    except NotConfigured:
        await _finish(db, d, "queued", "bot token not configured", retry_at=now + timedelta(minutes=10))
        return "deferred"
    except RetryAfter as exc:  # Telegram told us to slow down; not the message's fault
        await _finish(db, d, "queued", f"retry after {exc.seconds}s", retry_at=now + timedelta(seconds=exc.seconds + 1))
        return "deferred"
    except Exception as exc:  # noqa: BLE001 - any other failure is retried with backoff
        attempts = d.attempts + 1
        if attempts >= MAX_ATTEMPTS:
            await _finish(db, d, "failed", f"gave up: {exc}", count_attempt=True)
            return "failed"
        await _finish(db, d, "queued", str(exc), retry_at=now + backoff(attempts), count_attempt=True)
        return "retry"
    await _finish(db, d, "sent")
    return "sent"


async def opt_out_by_chat(db: AsyncSession, chat_id: str) -> bool:
    """Bot command /parent_off: stops Telegram messages for the account behind this chat."""
    user_id = (
        await db.execute(select(AuthIdentity.user_id).where(AuthIdentity.provider == "telegram", AuthIdentity.provider_user_id == chat_id))
    ).scalar_one_or_none()
    if user_id is None:
        return False
    prefs = await prefs_of(db, user_id)
    prefs.telegram_enabled = False
    db.add(prefs)
    await db.execute(
        update(GuardianDelivery).where(GuardianDelivery.guardian_id == user_id, GuardianDelivery.status == "queued")
        .values(status="skipped", last_error="guardian opted out")
    )
    await db.commit()
    return True


# ---------------------------------------------------------------- reports
@dataclass
class ChildReport:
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
    by_subject: list[dict]
    needs_attention: list[str]
    upcoming_exams: int


ATTENTION_BELOW = 60.0  # percent: below the usual passing score, measured per subject


async def build_report(db: AsyncSession, guardian_id: str, days: int = 7, now: Optional[datetime] = None) -> list[ChildReport]:
    """Per child, from measured data only. Comparisons appear only when both
    periods have released scores; nothing is estimated."""
    now = now or utcnow()
    since, before = now - timedelta(days=days), now - timedelta(days=2 * days)
    links = (
        await db.execute(
            select(GuardianLink, User).join(User, User.id == GuardianLink.student_id)
            .where(GuardianLink.guardian_id == guardian_id, GuardianLink.status == "active").order_by(User.name)
        )
    ).all()
    out: list[ChildReport] = []
    for link, student in links:
        scope = await g.scope_of(db, link)
        results = await g.results_of(db, student.id, scope.ids, limit=500)
        cur = [r for r in results if r["submitted_at"] and as_aware(r["submitted_at"]) >= since]
        prev = [r for r in results if r["submitted_at"] and before <= as_aware(r["submitted_at"]) < since]
        avg, prev_avg = g.average_of(cur), g.average_of(prev)
        subjects: dict[str, list[float]] = {}
        for r in cur:
            if r["released"] and r["subject"]:
                subjects.setdefault(r["subject"], []).append(r["percentage"])
        by_subject = [{"subject": s, "average": round(sum(v) / len(v), 1), "tests": len(v)} for s, v in sorted(subjects.items())]
        out.append(ChildReport(
            student_id=student.id, name=student.name, avatar_url=student.avatar_url, centers=[c.name for c in scope.centers], days=days,
            tests_completed=len(cur), hidden_results=sum(1 for r in cur if not r["released"]), average_percentage=avg,
            previous_average=prev_avg, change=round(avg - prev_avg, 1) if avg is not None and prev_avg is not None else None,
            active_days=len({as_aware(r["submitted_at"]).astimezone(TASHKENT).date() for r in cur}),
            by_subject=by_subject, needs_attention=[s["subject"] for s in by_subject if s["average"] < ATTENTION_BELOW],
            upcoming_exams=len([e for e in await g.upcoming_exams(db, student.id, scope.ids) if as_aware(e["start_at"]) <= now + timedelta(days=days)]),
        ))
    return out


def period_key(now: datetime, frequency: str) -> str:
    local = now.astimezone(TASHKENT)
    iso = local.isocalendar()
    return f"{iso.year}-W{iso.week:02d}" if frequency == "weekly" else f"{local.year}-{local.month:02d}"


async def send_weekly_reports(db: AsyncSession, now: Optional[datetime] = None) -> int:
    """Run weekly. Only guardians who chose `weekly` (every week) or `monthly`
    (first run of the month) get anything; once per period per guardian."""
    now = now or utcnow()
    local = now.astimezone(TASHKENT)
    rows = (await db.execute(select(GuardianPreference).where(GuardianPreference.weekly_report != "off"))).scalars().all()
    done = 0
    for prefs in rows:
        if prefs.weekly_report == "monthly" and local.day > 7:
            continue
        key = period_key(now, prefs.weekly_report)
        if (await db.execute(
            select(Notification.id).where(Notification.user_id == prefs.user_id, Notification.type == "parent_weekly_report",
                                          Notification.related_id == key).limit(1)
        )).first():
            continue
        if not await g.live_guardian_links(db, prefs.user_id):
            continue
        notify(db, prefs.user_id, "parent_weekly_report", "Ta'lim hisoboti", "", related_type="report", related_id=key,
               action_url="/parent/reports", params={"period": key, "frequency": prefs.weekly_report})
        if prefs.telegram_enabled and await telegram_chat_id(db, prefs.user_id):
            await _enqueue(db, prefs.user_id, prefs.user_id, "weekly_report", f"weekly_report:{prefs.user_id}:{key}",
                           {"period": key, "child": "—", "center": "—"})
        await db.commit()
        done += 1
    return done
