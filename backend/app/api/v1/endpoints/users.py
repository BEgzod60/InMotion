from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.api.deps import CurrentUser, DbSession
from app.core.config import get_settings
from app.core.security import ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME
from app.core.time import as_aware
from app.models.link_token import LinkToken
from app.schemas.user import LinkTokenOut, UserOut
from app.api.v1.endpoints.auth import REFRESH_COOKIE_PATH
from app.services import account_data
from app.services import demo as demo_service
from app.services import payments as payment_service
from app.services.rate_limit import enforce_rate_limit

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


@router.get("/me/export")
async def export_my_data(request: Request, user: CurrentUser, db: DbSession) -> JSONResponse:
    """Everything stored about the caller as one JSON download (data portability).
    Secrets and token hashes are never included."""
    await enforce_rate_limit(request, "account_export", limit=5, window_seconds=3600, key=user.id)
    data = await account_data.export_user_data(db, user)
    return JSONResponse(
        data,
        headers={"Content-Disposition": 'attachment; filename="inmotion-my-data.json"', "Cache-Control": "no-store"},
    )


class DeleteAccountIn(BaseModel):
    confirm: str  # must be exactly "DELETE" — a typed confirmation, not a checkbox


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_my_account(
    body: DeleteAccountIn, request: Request, response: Response, user: CurrentUser, db: DbSession
) -> Response:
    """Anonymises the account and signs the caller out everywhere. Irreversible.
    See app/services/account_data.py for exactly what is removed and what is kept."""
    await enforce_rate_limit(request, "account_delete", limit=3, window_seconds=3600, key=user.id)
    if body.confirm != "DELETE":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, 'Tasdiqlash uchun "DELETE" deb yozing')
    await demo_service.forbid_demo(db, user)
    await account_data.delete_account(db, user)
    await db.commit()

    out = Response(status_code=status.HTTP_204_NO_CONTENT)
    out.delete_cookie(ACCESS_COOKIE_NAME, path="/")
    out.delete_cookie(REFRESH_COOKIE_NAME, path=REFRESH_COOKIE_PATH)
    out.delete_cookie(CSRF_COOKIE_NAME, path="/")
    return out
