"""Background jobs — tech spec, `worker` service: "Fon ishlari: AI
import, tushuntirishlar, median vaqtlar, ball hisoblash, bot xabarlari."
Score calculation stays synchronous in the attempt-submit request (the
student is waiting on that response), everything else here runs off the
Arq queue via `app.worker.queue.enqueue`.

Every job is a plain `async def job(ctx, ...)` function, which is the
Arq calling convention (`ctx` is Arq's per-job context dict) — that also
makes each one directly callable/testable without a running worker.
"""

import logging
import statistics

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.attempt import Answer
from app.models.test import Question

logger = logging.getLogger("inmotion.worker")

MEDIAN_MIN_SAMPLES = 20  # tech spec: "Kamida 20 ta urinish yig'ilguncha bo'lim me'yori ishlatiladi"


async def generate_explanation(ctx, question_id: str) -> bool:
    """Tech spec: "tasdiqlangan savollar uchun o'zbekcha tushuntirish
    Batch API orqali fon rejimida yoziladi". Runs after an AI-import
    confirm, one job per newly created question.
    """
    from app.services.ai_import.ai_client import get_ai_client

    async with AsyncSessionLocal() as db:
        question = await db.get(Question, question_id)
        if question is None:
            return False

        client = get_ai_client()
        explanation = await client.generate_explanation(
            {
                "prompt": question.prompt,
                "options": question.options,
                "answer": question.answer,
                "type": question.type,
            }
        )
        question.explanation_uz = explanation
        await db.commit()
    return True


async def recompute_median_times(ctx) -> int:
    """Tech spec: "Median kechasi bir marta qayta hisoblanadi va
    questions.median_time_ms ga yoziladi" — median of `time_spent_ms`
    across students who answered that question *correctly*, skipped
    until enough samples exist (section defaults from tech spec apply
    until then: R&W ≈71s, Math ≈95s — enforced at the call site, not
    stored here).
    """
    updated = 0
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Question))
        questions = result.scalars().all()

        for question in questions:
            answers_result = await db.execute(
                select(Answer).where(Answer.question_id == question.id)
            )
            correct_times = [
                a.time_spent_ms
                for a in answers_result.scalars().all()
                if a.value == question.answer and a.time_spent_ms > 0
            ]
            if len(correct_times) < MEDIAN_MIN_SAMPLES:
                continue
            question.median_time_ms = int(statistics.median(correct_times))
            updated += 1

        await db.commit()

    logger.info("recompute_median_times: %s savol yangilandi", updated)
    return updated


async def notify_telegram(ctx, telegram_chat_id: str, text: str) -> bool:
    """Tech spec: worker's "bot xabarlari" job — e.g. streak reminders,
    result-ready notifications. Not wired to a scheduler yet; available
    for `enqueue("notify_telegram", chat_id, text)` calls.
    """
    from app.core.config import get_settings

    settings = get_settings()
    if not settings.telegram_bot_token:
        logger.warning("notify_telegram: TELEGRAM_BOT_TOKEN yo'q, xabar yuborilmadi")
        return False

    from aiogram import Bot

    bot = Bot(token=settings.telegram_bot_token)
    try:
        await bot.send_message(chat_id=telegram_chat_id, text=text)
        return True
    finally:
        await bot.session.close()


async def exam_housekeeping(ctx) -> dict:
    """Every minute: 'exam starting soon' reminders, closing finished exams."""
    from app.services.exams import housekeeping

    async with AsyncSessionLocal() as db:
        return await housekeeping(db)


async def deliver_telegram_notifications(ctx) -> int:
    """Every minute: copies new in-app notifications to Telegram for opted-in users."""
    from app.services.exams import deliver_telegram

    async def send(chat_id: str, text: str) -> bool:
        return await notify_telegram(ctx, chat_id, text)

    async with AsyncSessionLocal() as db:
        return await deliver_telegram(db, send)


async def send_parent_telegram(chat_id: str, text: str) -> bool:
    """Sender for the guardian queue: raises instead of returning False so the
    queue can tell "never again" (blocked bot) from "try later"."""
    from aiogram import Bot
    from aiogram.exceptions import TelegramForbiddenError, TelegramNetworkError, TelegramRetryAfter
    from aiogram.exceptions import TelegramBadRequest

    from app.core.config import get_settings
    from app.services.parent_notifications import NotConfigured, PermanentDeliveryError, RetryAfter

    settings = get_settings()
    if not settings.telegram_bot_token:
        raise NotConfigured()
    bot = Bot(token=settings.telegram_bot_token)
    try:
        await bot.send_message(chat_id=chat_id, text=text, disable_web_page_preview=True)
        return True
    except TelegramRetryAfter as exc:
        raise RetryAfter(int(exc.retry_after)) from exc
    except TelegramForbiddenError as exc:  # the guardian blocked or removed the bot
        raise PermanentDeliveryError(str(exc)[:120]) from exc
    except TelegramBadRequest as exc:
        if "chat not found" in str(exc).lower() or "user is deactivated" in str(exc).lower():
            raise PermanentDeliveryError(str(exc)[:120]) from exc
        raise
    except TelegramNetworkError:
        raise
    finally:
        await bot.session.close()


async def deliver_parent_telegram_job(ctx) -> dict:
    """Every minute: sends queued guardian messages (retry/backoff/caps inside)."""
    from app.services import parent_notifications

    async with AsyncSessionLocal() as db:
        return await parent_notifications.deliver_due(db, send_parent_telegram)


async def send_weekly_reports_job(ctx) -> int:
    """Mondays: weekly/monthly reports for guardians who chose them."""
    from app.services import parent_notifications

    async with AsyncSessionLocal() as db:
        return await parent_notifications.send_weekly_reports(db)
