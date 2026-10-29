"""In-process rate limiter for the auth endpoints.

Deliberately simple: a fixed-window counter per (bucket, client IP) in
memory. That is enough for one API process and adds no dependency; with
several workers the effective limit multiplies by the worker count, so a
shared Redis counter is the right upgrade once the app runs multi-process
(`settings.redis_url` is already configured for the job queue).
"""

import time
from collections import defaultdict
from typing import Optional

from fastapi import HTTPException, Request, status

_hits: dict[tuple[str, str], list[float]] = defaultdict(list)

# Stops the dict growing without bound on a long-running process.
_last_sweep = 0.0
_SWEEP_INTERVAL = 300


def _client_key(request: Request) -> str:
    # X-Forwarded-For is attacker-controlled unless a trusted proxy sets it;
    # only the first hop is used and the socket address is the fallback.
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _sweep(now: float) -> None:
    global _last_sweep
    if now - _last_sweep < _SWEEP_INTERVAL:
        return
    _last_sweep = now
    for key in list(_hits):
        if not _hits[key] or now - _hits[key][-1] > _SWEEP_INTERVAL:
            del _hits[key]


async def enforce_rate_limit(
    request: Request,
    bucket: str,
    *,
    limit: int,
    window_seconds: int,
    key: Optional[str] = None,
) -> None:
    now = time.time()
    _sweep(now)

    entry = (bucket, key or _client_key(request))
    recent = [t for t in _hits[entry] if now - t < window_seconds]
    if len(recent) >= limit:
        retry_after = int(window_seconds - (now - recent[0])) + 1
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Juda ko'p urinish — birozdan so'ng qayta urinib ko'ring",
            headers={"Retry-After": str(retry_after)},
        )

    recent.append(now)
    _hits[entry] = recent


def reset() -> None:
    """Test helper — clears every counter."""
    _hits.clear()
