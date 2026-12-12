from typing import Optional

from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel

from app.api.deps import CurrentUser, DbSession
from app.core.config import get_settings
from app.core.security import (
    ADMIN_2FA_COOKIE_NAME,
    ADMIN_2FA_EXPIRE_HOURS,
    create_admin_2fa_token,
    decode_admin_2fa_token,
)
from app.models.user import User
from app.services import totp as totp_service

router = APIRouter(prefix="/2fa", tags=["2fa"])
settings = get_settings()


class CodeIn(BaseModel):
    code: str


class TwoFactorStatusOut(BaseModel):
    enabled: bool
    verified: bool
    role: str


class TwoFactorSetupOut(BaseModel):
    secret: str
    otpauth_url: str
    qr_svg: str


def set_admin_2fa_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        ADMIN_2FA_COOKIE_NAME,
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=ADMIN_2FA_EXPIRE_HOURS * 3600,
        path="/",
    )


def clear_admin_2fa_cookie(response: Response) -> None:
    response.delete_cookie(ADMIN_2FA_COOKIE_NAME, path="/")


@router.get("/status", response_model=TwoFactorStatusOut)
async def get_2fa_status(request: Request, user: CurrentUser) -> TwoFactorStatusOut:
    """Return whether 2FA is enabled and whether it has been verified in current session."""
    token = request.cookies.get(ADMIN_2FA_COOKIE_NAME)
    verified = False
    if token and decode_admin_2fa_token(token) == user.id:
        verified = True

    return TwoFactorStatusOut(
        enabled=bool(user.totp_enabled),
        verified=verified,
        role=user.role,
    )


@router.post("/setup", response_model=TwoFactorSetupOut)
async def setup_2fa(user: CurrentUser, db: DbSession) -> TwoFactorSetupOut:
    """Generate or retrieve a TOTP secret and provisioning QR code.

    Available to admin/editor roles. Saves the candidate secret on the user row,
    keeping totp_enabled False until confirmed with /2fa/enable.
    """
    if user.role not in ("admin", "content_editor"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Faqat adminlar uchun")

    # If not already configured, generate a new secret
    if not user.totp_secret or not user.totp_enabled:
        user.totp_secret = totp_service.generate_secret()
        await db.commit()
        await db.refresh(user)

    account_name = user.email or user.name or f"admin_{user.id[:8]}"
    uri = totp_service.get_provisioning_uri(user.totp_secret, account_name=account_name)
    qr_svg = totp_service.generate_qr_svg(uri)

    return TwoFactorSetupOut(
        secret=user.totp_secret,
        otpauth_url=uri,
        qr_svg=qr_svg,
    )


@router.post("/enable")
async def enable_2fa(payload: CodeIn, user: CurrentUser, db: DbSession, response: Response):
    """Confirm the candidate TOTP secret with a code from Google Authenticator,

    enabling 2FA and issuing the 2FA session cookie.
    """
    if user.role not in ("admin", "content_editor"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Faqat adminlar uchun")

    if not user.totp_secret:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Avval 2FA sozlashni boshlang")

    if not totp_service.verify_code(user.totp_secret, payload.code):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tasdiqlash kodi noto'g'ri yoki muddati o'tgan")

    user.totp_enabled = True
    await db.commit()
    await db.refresh(user)

    token = create_admin_2fa_token(user.id)
    set_admin_2fa_cookie(response, token)
    return {"success": True, "message": "Google Authenticator muvaffaqiyatli faollashtirildi"}


@router.post("/verify")
async def verify_2fa(payload: CodeIn, user: CurrentUser, response: Response):
    """Verify 6-digit code for an already enabled 2FA account to unlock admin session."""
    if user.role not in ("admin", "content_editor"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Faqat adminlar uchun")

    if not user.totp_enabled or not user.totp_secret:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "2FA yoqilmagan")

    if not totp_service.verify_code(user.totp_secret, payload.code):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Kiritilgan kod noto'g'ri yoki muddati o'tgan")

    token = create_admin_2fa_token(user.id)
    set_admin_2fa_cookie(response, token)
    return {"verified": True, "message": "Muvaffaqiyatli tasdiqlandi"}


@router.post("/disable")
async def disable_2fa(payload: CodeIn, user: CurrentUser, db: DbSession, response: Response):
    """Disable 2FA after verifying the current TOTP code."""
    if user.role not in ("admin", "content_editor"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Faqat adminlar uchun")

    if not user.totp_enabled:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "2FA allaqachon o'chirilgan")

    if not totp_service.verify_code(user.totp_secret, payload.code):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Kiritilgan kod noto'g'ri")

    user.totp_enabled = False
    user.totp_secret = None
    await db.commit()
    await db.refresh(user)

    clear_admin_2fa_cookie(response)
    return {"success": True, "message": "Google Authenticator o'chirildi"}
