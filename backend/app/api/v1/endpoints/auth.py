from typing import Optional

from fastapi import APIRouter, Cookie, HTTPException, Request, Response, status

from app.api.deps import DbSession
from app.core.config import get_settings
from app.core.security import REFRESH_COOKIE_NAME, create_access_token
from app.models.user import User
from app.schemas.user import TelegramAuthIn, TokenOut, UserOut
from app.services import sessions
from app.services.accounts import get_or_create_user
from app.services.telegram_auth import validate_init_data

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


def _set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        REFRESH_COOKIE_NAME,
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.refresh_token_expire_days * 24 * 60 * 60,
        path="/api/v1/auth",
    )


async def _issue_tokens(db: DbSession, response: Response, request: Request, user) -> TokenOut:
    refresh = await sessions.create_session(
        db, user.id, device=request.headers.get("user-agent")
    )
    _set_refresh_cookie(response, refresh)
    return TokenOut(access_token=create_access_token(subject=user.id), user=UserOut.model_validate(user))


@router.post("/telegram", response_model=TokenOut)
async def login_with_telegram(
    payload: TelegramAuthIn, db: DbSession, response: Response, request: Request
) -> TokenOut:
    profile = validate_init_data(payload.init_data, settings.telegram_bot_token)
    if profile is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "initData imzosi noto'g'ri")

    user = await get_or_create_user(db, "telegram", str(profile["id"]), profile)
    return await _issue_tokens(db, response, request, user)


@router.post("/refresh", response_model=TokenOut)
async def refresh_access_token(
    db: DbSession,
    response: Response,
    request: Request,
    upscore_refresh: Optional[str] = Cookie(default=None),
) -> TokenOut:
    """Silent re-auth for long sessions — a 134-minute mock outlives a
    15-minute access token several times over."""
    if not upscore_refresh:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sessiya topilmadi")

    rotated = await sessions.rotate_session(db, upscore_refresh)
    if rotated is None:
        response.delete_cookie(REFRESH_COOKIE_NAME, path="/api/v1/auth")
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sessiya muddati tugagan")

    user_id, new_token = rotated
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Foydalanuvchi topilmadi")

    _set_refresh_cookie(response, new_token)
    return TokenOut(access_token=create_access_token(subject=user.id), user=UserOut.model_validate(user))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    db: DbSession,
    response: Response,
    upscore_refresh: Optional[str] = Cookie(default=None),
) -> None:
    if upscore_refresh:
        await sessions.revoke_session(db, upscore_refresh)
    response.delete_cookie(REFRESH_COOKIE_NAME, path="/api/v1/auth")


@router.post("/dev-login", response_model=TokenOut, include_in_schema=False)
async def dev_login(
    db: DbSession,
    response: Response,
    request: Request,
    telegram_id: str = "dev-user",
) -> TokenOut:
    """Local-only shortcut so the API is testable without a real Telegram
    bot token. Not mounted under /admin and not meant for prod traffic.
    """
    if settings.environment == "prod":
        raise HTTPException(status.HTTP_404_NOT_FOUND)

    user = await get_or_create_user(
        db, "telegram", telegram_id, {"first_name": "Dev", "last_name": "User"}
    )
    return await _issue_tokens(db, response, request, user)
