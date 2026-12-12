"""Best-effort job enqueue: uses the real Arq/Redis queue when Redis is
reachable (production), and falls back to running the job inline
otherwise (local dev without a Redis server). This keeps the app fully
functional with zero extra infrastructure while still being wired
correctly for a real `arq` worker process — nothing silently gets
dropped either way.
"""

import logging
from typing import Optional

from arq import ArqRedis, create_pool
from arq.connections import RedisSettings

from app.core.config import get_settings

logger = logging.getLogger("inmotion.worker")

_pool: Optional[ArqRedis] = None
_pool_failed = False


async def _get_pool() -> Optional[ArqRedis]:
    global _pool, _pool_failed
    if _pool is not None:
        return _pool
    if _pool_failed:
        return None

    settings = get_settings()
    try:
        redis_settings = RedisSettings.from_dsn(settings.redis_url)
        _pool = await create_pool(redis_settings, retry=0)
        return _pool
    except Exception as exc:  # noqa: BLE001 — any connect failure must fall back, not crash the request
        logger.info("Arq/Redis navbatiga ulanib bo'lmadi (%s) — ishlar darhol bajariladi", exc)
        _pool_failed = True
        return None


async def enqueue(job_name: str, *args, **kwargs) -> None:
    pool = await _get_pool()
    if pool is not None:
        try:
            await pool.enqueue_job(job_name, *args, **kwargs)
            return
        except Exception:
            logger.exception("Navbatga qo'yish muvaffaqiyatsiz, darhol bajarilmoqda: %s", job_name)

    from app.worker import jobs

    func = getattr(jobs, job_name)
    await func({}, *args, **kwargs)
