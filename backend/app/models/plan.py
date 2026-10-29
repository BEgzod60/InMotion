"""Subscription plans shown on the student-facing /app/premium page.

Rows are managed by an admin, so adding, repricing or hiding a plan needs no
deploy. Prices are whole so'm — there are no fractions to round.
"""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import JSON, Boolean, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Plan(Base):
    __tablename__ = "subscription_plans"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(64))  # "PRO"
    price_per_day: Mapped[int] = mapped_column(Integer)
    price_per_month: Mapped[int] = mapped_column(Integer)
    tagline: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    features: Mapped[list] = mapped_column(JSON, default=list)  # list[str]
    cta_label: Mapped[str] = mapped_column(String(64), default="Tanlash")
    # Draws the "Sizga tavsiya etamiz" banner and highlight on the card.
    is_recommended: Mapped[bool] = mapped_column(Boolean, default=False)
    # Hidden plans stay in the database but disappear from the public page.
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
