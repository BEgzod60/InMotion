"""Telegram sign-in by bot deep link.

The Login Widget only works on a domain registered with BotFather, which
rules out local development and any deployment without a public HTTPS
host. This flow needs neither: the browser asks for a request, opens
`t.me/<bot>?start=login_<start_token>`, the user presses Start, and the
bot — which has already authenticated them inside Telegram — approves it
server-side. Nothing the browser sends identifies the user.

Modelled on the OAuth 2.0 Device Authorization Grant, including its split
between a public code and a secret the client polls with:

  * `start_token`  travels through Telegram and is effectively public.
  * `poll_token`   never leaves the browser; only its hash is stored.

Without that split, anyone who saw the t.me link could poll it and walk
away with the victim's session.
"""

import secrets
import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

# Long enough to switch apps and press Start, short enough that an
# abandoned request is not left waiting.
LOGIN_REQUEST_TTL_SECONDS = 300

STATUS_PENDING = "pending"
STATUS_APPROVED = "approved"
STATUS_CONSUMED = "consumed"


def _uuid() -> str:
    return str(uuid.uuid4())


def new_start_token() -> str:
    """Telegram caps the /start payload at 64 characters and allows only
    A-Z a-z 0-9 _ -, so this stays short and URL-safe."""
    return secrets.token_urlsafe(16).replace("=", "")


def new_poll_token() -> str:
    return secrets.token_urlsafe(32)


class TelegramLoginRequest(Base):
    __tablename__ = "telegram_login_requests"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    start_token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    poll_token_hash: Mapped[str] = mapped_column(String(64), index=True)
    status: Mapped[str] = mapped_column(String(16), default=STATUS_PENDING)
    user_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id"), nullable=True
    )
    # Where to send the browser once the bot approves.
    next_path: Mapped[str] = mapped_column(String(255), default="/app")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
