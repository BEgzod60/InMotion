"""Arq worker entrypoint. Run with:

    arq app.worker.main.WorkerSettings

Needs a real Redis server (`REDIS_URL` in `.env`) — without one, jobs
still run, just inline wherever `app.worker.queue.enqueue` is called
(see that module's docstring), so this process is only needed once you
want jobs running off the request path in production.
"""

from typing import ClassVar

from arq.connections import RedisSettings
from arq.cron import cron

from app.core.config import get_settings
from app.worker.jobs import (
    deliver_parent_telegram_job,
    deliver_telegram_notifications,
    exam_housekeeping,
    generate_explanation,
    notify_telegram,
    recompute_median_times,
    send_weekly_reports_job,
)

settings = get_settings()


class WorkerSettings:
    functions: ClassVar = [
        generate_explanation,
        recompute_median_times,
        notify_telegram,
        exam_housekeeping,
        deliver_telegram_notifications,
        deliver_parent_telegram_job,
        send_weekly_reports_job,
    ]
    cron_jobs: ClassVar = [
        # tech spec: "Median kechasi bir marta qayta hisoblanadi"
        cron(recompute_median_times, hour=3, minute=0),
        cron(exam_housekeeping, minute=set(range(60))),
        cron(deliver_telegram_notifications, minute=set(range(60))),
        cron(deliver_parent_telegram_job, minute=set(range(60))),
        # Monday 04:00 UTC = 09:00 in Tashkent
        cron(send_weekly_reports_job, weekday=0, hour=4, minute=0),
    ]
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
