import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import JSON, DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Notification(Base):
    """In-app notification (bell icon). `type` is a free slug such as
    `center_invitation`, `test_assigned`, `center_approved`; `related_type` /
    `related_id` point at the object it is about and `action_url` is where a
    click takes the user."""

    __tablename__ = "notifications"
    __table_args__ = (Index("ix_notifications_user_read", "user_id", "read_at", "created_at"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(32))
    title: Mapped[str] = mapped_column(String(255))
    message: Mapped[str] = mapped_column(Text, default="")
    related_type: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    related_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    action_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    # Values the client needs to render `type` in the reader's language; None on old rows.
    params: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    telegram_sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
