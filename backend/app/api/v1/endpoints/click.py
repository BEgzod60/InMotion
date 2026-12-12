"""Click SHOP-API (Prepare / Complete), called BY Click on our server.

Spec: https://docs.click.uz/click-api-request/
Each request is signed with MD5 over the fields plus our secret key; an
invalid signature is answered with error -1 and nothing is changed.
"""

import logging
from decimal import Decimal, InvalidOperation
from typing import Any

from fastapi import APIRouter, Request
from sqlalchemy.exc import IntegrityError

from app.api.deps import DbSession
from app.core.config import get_settings
from app.models.payment import Payment
from app.services import payments as svc

logger = logging.getLogger("inmotion.click")
router = APIRouter(prefix="/payments/click", tags=["payments"])

OK = (0, "Success")
SIGN_FAILED = (-1, "SIGN CHECK FAILED!")
BAD_AMOUNT = (-2, "Incorrect parameter amount")
BAD_ACTION = (-3, "Action not found")
ALREADY_PAID = (-4, "Already paid")
NO_ORDER = (-5, "User does not exist")
NO_TX = (-6, "Transaction does not exist")
BAD_REQUEST = (-8, "Error in request from click")
CANCELLED = (-9, "Transaction cancelled")


def _reply(form: dict, code_note: tuple[int, str], **extra: Any) -> dict:
    code, note = code_note
    return {
        "click_trans_id": form.get("click_trans_id"), "merchant_trans_id": form.get("merchant_trans_id"),
        **extra, "error": code, "error_note": note,
    }


def _amount_matches(form: dict, payment: Payment) -> bool:
    try:
        return Decimal(str(form.get("amount"))) == Decimal(payment.amount)
    except (InvalidOperation, ValueError):
        return False


def _valid(form: dict, action: str) -> bool:
    """Common checks: service id, action and the MD5 signature."""
    s = get_settings()
    if not s.click_secret_key or form.get("service_id") != s.click_service_id or form.get("action") != action:
        return False
    parts = [form.get("click_trans_id", ""), form.get("service_id", ""), s.click_secret_key, form.get("merchant_trans_id", "")]
    if action == "1":
        parts.append(form.get("merchant_prepare_id", ""))
    parts += [form.get("amount", ""), form.get("action", ""), form.get("sign_time", "")]
    return svc.safe_equal(svc.click_sign(*parts), str(form.get("sign_string", "")).lower())


async def _load(form: dict, db: DbSession) -> Payment | None:
    payment = await svc.get_payment(db, form.get("merchant_trans_id"))
    return payment if payment is not None and payment.provider == "click" else None


@router.post("/prepare", include_in_schema=False)
async def prepare(request: Request, db: DbSession) -> dict:
    form = {k: str(v) for k, v in (await request.form()).items()}
    s = get_settings()
    if form.get("service_id") != s.click_service_id:
        return _reply(form, BAD_REQUEST, merchant_prepare_id=None)
    if form.get("action") != "0":
        return _reply(form, BAD_ACTION, merchant_prepare_id=None)
    if not _valid(form, "0"):
        return _reply(form, SIGN_FAILED, merchant_prepare_id=None)
    payment = await _load(form, db)
    if payment is None:
        return _reply(form, NO_ORDER, merchant_prepare_id=None)
    if not _amount_matches(form, payment):
        return _reply(form, BAD_AMOUNT, merchant_prepare_id=None)
    if payment.status == "paid":
        return _reply(form, ALREADY_PAID, merchant_prepare_id=None)
    if payment.status != "pending":
        return _reply(form, CANCELLED, merchant_prepare_id=None)
    pid = payment.id
    payment.provider_trans_id, payment.state = form.get("click_trans_id"), 1
    try:
        await db.commit()
    except IntegrityError:  # this click_trans_id already belongs to another order
        await db.rollback()
        return _reply(form, BAD_REQUEST, merchant_prepare_id=None)
    return _reply(form, OK, merchant_prepare_id=pid)


@router.post("/complete", include_in_schema=False)
async def complete(request: Request, db: DbSession) -> dict:
    form = {k: str(v) for k, v in (await request.form()).items()}
    s = get_settings()
    if form.get("service_id") != s.click_service_id:
        return _reply(form, BAD_REQUEST, merchant_confirm_id=None)
    if form.get("action") != "1":
        return _reply(form, BAD_ACTION, merchant_confirm_id=None)
    if not _valid(form, "1"):
        return _reply(form, SIGN_FAILED, merchant_confirm_id=None)
    payment = await _load(form, db)
    if payment is None:
        return _reply(form, NO_ORDER, merchant_confirm_id=None)
    if form.get("merchant_prepare_id") != payment.id or payment.provider_trans_id != form.get("click_trans_id"):
        return _reply(form, NO_TX, merchant_confirm_id=None)
    if payment.status == "paid":
        return _reply(form, ALREADY_PAID, merchant_confirm_id=None)
    if payment.status != "pending":
        return _reply(form, CANCELLED, merchant_confirm_id=None)
    if not _amount_matches(form, payment):
        return _reply(form, BAD_AMOUNT, merchant_confirm_id=None)
    try:
        click_error = int(form.get("error", "0"))
    except ValueError:
        return _reply(form, BAD_REQUEST, merchant_confirm_id=None)
    pid = payment.id
    if click_error < 0:  # Click could not take the money: close the order
        payment.state, payment.status = -1, "cancelled"
        await db.commit()
        return _reply(form, CANCELLED, merchant_confirm_id=None)
    if await svc.claim_performed(db, pid):
        await db.refresh(payment)
        await svc.grant(db, payment)
    await db.commit()
    return _reply(form, OK, merchant_confirm_id=pid)
