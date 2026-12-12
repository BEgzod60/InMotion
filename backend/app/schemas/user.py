from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.schemas.common import UtcDatetime


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: Optional[str]
    phone: Optional[str]
    email: Optional[str]
    avatar_url: Optional[str]
    role: str
    language: str
    points: int
    totp_enabled: bool = False
    # Active paid plan ("pro" | "premium") and when it ends; filled by /users/me.
    plan: Optional[str] = None
    plan_expires_at: Optional[UtcDatetime] = None


class TelegramAuthIn(BaseModel):
    init_data: str
    referral_code: Optional[str] = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class LinkTokenOut(BaseModel):
    token: str
    expires_at: UtcDatetime
    deep_link: Optional[str]


class TelegramLoginRequestOut(BaseModel):
    """Handed to the browser when a bot deep-link sign-in starts."""

    poll_token: str
    deep_link: str
    expires_at: UtcDatetime


class TelegramLoginStatusOut(BaseModel):
    status: str  # pending | approved | expired | unknown
    user: Optional[UserOut] = None
    next: Optional[str] = None
