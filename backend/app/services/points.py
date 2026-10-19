from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.points import PointsLedger
from app.models.user import User

DAILY_LIMIT = 500


async def award_points(db: AsyncSession, *, user_id: str, delta: int, reason: str, ref_id: str) -> bool:
    """Idempotent, per tech spec: (user_id, reason, ref_id) is unique, so a
    retried request never double-awards. Returns True if points were newly
    credited, False if this (reason, ref_id) was already recorded.
    """
    entry = PointsLedger(user_id=user_id, delta=delta, reason=reason, ref_id=ref_id)
    db.add(entry)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        return False

    user = await db.get(User, user_id)
    if user:
        user.points = (user.points or 0) + delta
    await db.commit()
    return True


async def balance(db: AsyncSession, user_id: str) -> int:
    result = await db.execute(
        select(PointsLedger.delta).where(PointsLedger.user_id == user_id)
    )
    return sum(result.scalars().all())
