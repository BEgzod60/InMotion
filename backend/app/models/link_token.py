import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class LinkToken(Base):
    """One-time token for 'bir tugma bilan bog'lash': a user already
    signed in (e.g. via Google) requests a token, we hand them
    t.me/<bot>?start=link_<token>, and the bot attaches whichever
    Telegram account opens that link to this user. Tech spec calls for
    Redis with a 10-minute TTL; a DB row with `expires_at` gives the same
    one-time, expiring behaviour without adding a Redis dependency yet.
    """

    __tablename__ = "link_tokens"

    token: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: _uuid().replace("-", ""))
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    consumed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
