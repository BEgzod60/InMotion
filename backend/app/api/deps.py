from typing import Annotated, Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import (
    ACCESS_COOKIE_NAME,
    ADMIN_2FA_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    CSRF_HEADER_NAME,
    decode_access_token,
    decode_admin_2fa_token,
)
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)

DbSession = Annotated[AsyncSession, Depends(get_db)]

SAFE_METHODS = {"GET", "HEAD", "OPTIONS", "TRACE"}


def _token_from(request: Request, credentials: Optional[HTTPAuthorizationCredentials]) -> Optional[str]:
    """The browser authenticates with an HttpOnly cookie; the Telegram mini
    app and the API tests still send a Bearer header."""
    if credentials is not None:
        return credentials.credentials
    return request.cookies.get(ACCESS_COOKIE_NAME)


def _check_csrf(request: Request) -> None:
    """Double-submit check, applied only to cookie-authenticated writes.

    SameSite=Lax already blocks cross-site POSTs from sending the cookie;
    this is the second lock, and it is skipped for Bearer requests because
    a header-authenticated call cannot be forged by a foreign page.
    """
    if request.method in SAFE_METHODS:
        return

    cookie_token = request.cookies.get(CSRF_COOKIE_NAME)
    header_token = request.headers.get(CSRF_HEADER_NAME)
    if not cookie_token or not header_token or cookie_token != header_token:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "CSRF tokeni mos kelmadi")


async def get_current_user(
    request: Request,
    db: DbSession,
    credentials: Annotated[Optional[HTTPAuthorizationCredentials], Depends(bearer_scheme)],
) -> User:
    token = _token_from(request, credentials)
    if token is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Tizimga kirilmagan")

    if credentials is None:
        _check_csrf(request)

    user_id = decode_access_token(token)
    if user_id is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token yaroqsiz")

    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Foydalanuvchi topilmadi")
    # Self-deleted accounts keep their row (anonymised) but must never act again,
    # even with an access token issued before the deletion.
    if user.role == "deleted":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Akkaunt o'chirilgan")

    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


async def get_optional_user(
    request: Request,
    db: DbSession,
    credentials: Annotated[Optional[HTTPAuthorizationCredentials], Depends(bearer_scheme)],
) -> Optional[User]:
    """For public endpoints that return a little extra when signed in."""
    try:
        return await get_current_user(request, db, credentials)
    except HTTPException:
        return None


OptionalUser = Annotated[Optional[User], Depends(get_optional_user)]


def require_roles(*roles: str, enforce_2fa: bool = True):
    """Admin panel role gate — matches the tech spec's role table: Admin
    sees everything; Kontent muharriri is confined to tests/questions and
    never sees payments or user data.

    Role comes from the database row, never from the identity provider: a
    Google or Telegram sign-in grants no privilege by itself.

    If 2FA is enabled for this user, a valid inmotion_admin_2fa cookie is required.
    """

    async def _check(request: Request, user: CurrentUser) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Ruxsat yo'q")
        if enforce_2fa and user.totp_enabled:
            token = request.cookies.get(ADMIN_2FA_COOKIE_NAME)
            if not token or decode_admin_2fa_token(token) != user.id:
                raise HTTPException(status.HTTP_403_FORBIDDEN, "2FA_REQUIRED")
        return user

    return _check


AdminOrEditor = Annotated[User, Depends(require_roles("admin", "content_editor"))]
AdminOnly = Annotated[User, Depends(require_roles("admin"))]
