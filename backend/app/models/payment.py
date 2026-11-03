import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Payment(Base):
    """One purchase of one plan. `id` is the order id the provider sends back
    (Payme `account.order_id`, Click `merchant_trans_id`).

    `state` follows Payme's numbers for both providers: 0 new, 1 created
    (Click: prepared), 2 performed (paid), -1 cancelled before payment,
    -2 refunded after payment. `status` is the human-readable twin.
    """

    __tablename__ = "payments"
    __table_args__ = (
        UniqueConstraint("provider", "provider_trans_id", name="uq_payment_provider_trans"),
        Index("ix_payments_user_created", "user_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    plan_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("subscription_plans.id"), nullable=True)
    plan_slug: Mapped[str] = mapped_column(String(64))  # snapshot: the plan may be renamed later
    plan_name: Mapped[str] = mapped_column(String(64))
    days: Mapped[int] = mapped_column(Integer, default=30)
    amount: Mapped[int] = mapped_column(Integer)  # whole so'm
    provider: Mapped[str] = mapped_column(String(8))  # payme | click
    status: Mapped[str] = mapped_column(String(12), default="pending", index=True)  # pending|paid|cancelled|refunded
    state: Mapped[int] = mapped_column(Integer, default=0)
    provider_trans_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    provider_create_time: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)  # ms (Payme `time`)
    perform_time: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)  # ms
    cancel_time: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)  # ms
    cancel_reason: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    paid_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class Subscription(Base):
    """The user's current paid plan. One row per user; every payment extends it."""

    __tablename__ = "subscriptions"

    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), primary_key=True)
    plan_slug: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
