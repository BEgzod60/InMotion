from typing import Literal, Optional

from pydantic import BaseModel

from app.schemas.common import UtcDatetime


class CheckoutIn(BaseModel):
    plan_slug: str
    provider: Literal["payme", "click"]


class CheckoutOut(BaseModel):
    payment_id: str
    url: str
    amount: int


class PaymentOut(BaseModel):
    id: str
    plan_name: str
    days: int
    amount: int
    provider: str
    status: str
    created_at: UtcDatetime
    paid_at: Optional[UtcDatetime]


class PaymentPage(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[PaymentOut]


class AdminPaymentOut(PaymentOut):
    user_id: str
    user_name: Optional[str]
    user_email: Optional[str]


class ProvidersOut(BaseModel):
    payme: bool
    click: bool
