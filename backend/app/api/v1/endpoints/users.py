from datetime import datetime, timedelta, timezone

from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession
from app.core.config import get_settings
from app.core.time import as_aware
from app.models.link_token import LinkToken
from app.schemas.user import LinkTokenOut, UserOut
from app.services import payments as payment_service

router = APIRouter(prefix="/users", tags=["users"])
settings = get_settings()


@router.get("/me", response_model=UserOut)
async def get_me(user: CurrentUser, db: DbSession) -> UserOut:
    out = UserOut.model_validate(user)
    sub = await payment_service.active_subscription(db, user.id)
    if sub is not None:
        out.plan, out.plan_expires_at = payment_service.plan_key(sub.plan_slug), as_aware(sub.expires_at)  # SQLite drops tzinfo
    return out


@router.post("/me/link-telegram/token", response_model=LinkTokenOut)
async def create_link_token(user: CurrentUser, db: DbSession) -> LinkTokenOut:
    """"Bir tugma bilan bog'lash": issues a one-time, 10-minute token the
    bot accepts via `/start link_<token>` to attach a Telegram identity
    to this (e.g. Google-signed-in) account."""
    token = LinkToken(
        user_id=user.id,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    db.add(token)
    await db.commit()
    await db.refresh(token)

    deep_link = None
    if settings.telegram_bot_username:
        deep_link = f"https://t.me/{settings.telegram_bot_username}?start=link_{token.token}"

    return LinkTokenOut(token=token.token, expires_at=token.expires_at, deep_link=deep_link)
