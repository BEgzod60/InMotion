from fastapi import APIRouter, HTTPException, status

from app.api.deps import DbSession
from app.core.config import get_settings
from app.core.security import create_access_token
from app.schemas.user import TelegramAuthIn, TokenOut, UserOut
from app.services.accounts import get_or_create_user
from app.services.telegram_auth import validate_init_data

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


@router.post("/telegram", response_model=TokenOut)
async def login_with_telegram(payload: TelegramAuthIn, db: DbSession) -> TokenOut:
    profile = validate_init_data(payload.init_data, settings.telegram_bot_token)
    if profile is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "initData imzosi noto'g'ri")

    user = await get_or_create_user(db, "telegram", str(profile["id"]), profile)
    token = create_access_token(subject=user.id)
    return TokenOut(access_token=token, user=UserOut.model_validate(user))


@router.post("/dev-login", response_model=TokenOut, include_in_schema=False)
async def dev_login(db: DbSession, telegram_id: str = "dev-user") -> TokenOut:
    """Local-only shortcut so the API is testable without a real Telegram
    bot token. Not mounted under /admin and not meant for prod traffic.
    """
    if settings.environment == "prod":
        raise HTTPException(status.HTTP_404_NOT_FOUND)

    user = await get_or_create_user(
        db, "telegram", telegram_id, {"first_name": "Dev", "last_name": "User"}
    )
    token = create_access_token(subject=user.id)
    return TokenOut(access_token=token, user=UserOut.model_validate(user))
