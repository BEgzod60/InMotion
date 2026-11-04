"""Bell-icon notifications for the signed-in user."""

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select, update

from app.api.deps import CurrentUser, DbSession
from app.core.time import utcnow
from app.models.notification import Notification
from app.models.user import AuthIdentity
from app.schemas.education import NotificationOut, NotificationPage, TelegramPrefIn, TelegramPrefOut

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _out(n: Notification) -> NotificationOut:
    return NotificationOut(
        id=n.id,
        type=n.type,
        title=n.title,
        message=n.message,
        related_type=n.related_type,
        related_id=n.related_id,
        action_url=n.action_url,
        params=n.params,
        read=n.read_at is not None,
        created_at=n.created_at,
    )


async def _unread(db: DbSession, user_id: str) -> int:
    return (
        await db.execute(
            select(func.count(Notification.id)).where(
                Notification.user_id == user_id, Notification.read_at.is_(None)
            )
        )
    ).scalar_one()


@router.get("", response_model=NotificationPage)
async def list_notifications(
    user: CurrentUser,
    db: DbSession,
    unread_only: bool = False,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> NotificationPage:
    where = [Notification.user_id == user.id]
    if unread_only:
        where.append(Notification.read_at.is_(None))
    total = (await db.execute(select(func.count(Notification.id)).where(*where))).scalar_one()
    rows = (
        await db.execute(
            select(Notification)
            .where(*where)
            .order_by(Notification.created_at.desc(), Notification.id)
            .offset(offset)
            .limit(limit)
        )
    ).scalars().all()
    return NotificationPage(
        total=total,
        limit=limit,
        offset=offset,
        unread_count=await _unread(db, user.id),
        items=[_out(n) for n in rows],
    )


@router.get("/unread-count")
async def unread_count(user: CurrentUser, db: DbSession) -> dict:
    return {"unread_count": await _unread(db, user.id)}


@router.post("/{notification_id}/read", response_model=NotificationOut)
async def mark_read(notification_id: str, user: CurrentUser, db: DbSession) -> NotificationOut:
    n = await db.get(Notification, notification_id)
    if n is None or n.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bildirishnoma topilmadi")
    if n.read_at is None:
        n.read_at = utcnow()
        await db.commit()
    return _out(n)


@router.post("/read-all")
async def mark_all_read(user: CurrentUser, db: DbSession) -> dict:
    await db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=utcnow())
    )
    await db.commit()
    return {"unread_count": 0}


async def _linked(db: DbSession, user_id: str) -> bool:
    return (
        await db.execute(select(AuthIdentity.id).where(AuthIdentity.user_id == user_id, AuthIdentity.provider == "telegram").limit(1))
    ).first() is not None


@router.get("/preferences", response_model=TelegramPrefOut)
async def get_preferences(user: CurrentUser, db: DbSession) -> TelegramPrefOut:
    return TelegramPrefOut(telegram_notifications=user.telegram_notifications, telegram_linked=await _linked(db, user.id))


@router.put("/preferences", response_model=TelegramPrefOut)
async def set_preferences(body: TelegramPrefIn, user: CurrentUser, db: DbSession) -> TelegramPrefOut:
    """Opt-in/out of Telegram copies. Needs a linked Telegram account."""
    linked = await _linked(db, user.id)
    if body.telegram_notifications and not linked:
        raise HTTPException(status.HTTP_409_CONFLICT, "Avval Telegram hisobingizni ulang (botga /start yuboring)")
    user.telegram_notifications = body.telegram_notifications
    await db.commit()
    return TelegramPrefOut(telegram_notifications=user.telegram_notifications, telegram_linked=linked)
