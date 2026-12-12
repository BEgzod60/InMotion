"""Payme Merchant API (JSON-RPC 2.0), called BY Payme on our server.

Spec: https://developer.help.paycom.uz/protokol-merchant-api
Everything is answered with HTTP 200; failures are JSON-RPC `error` objects.
The endpoint is public but every request must carry `Authorization: Basic
base64("Paycom:<key>")`; an empty or wrong key is rejected with -32504.
"""

import base64
import logging
from typing import Any, Optional

from fastapi import APIRouter, Request
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import DbSession
from app.core.config import get_settings
from app.models.payment import Payment
from app.services import payments as svc

logger = logging.getLogger("inmotion.payme")
router = APIRouter(prefix="/payments", tags=["payments"])

TX_TIMEOUT_MS = 12 * 60 * 60 * 1000  # Payme cancels a created transaction after 12 hours


class PaymeError(Exception):
    def __init__(self, code: int, uz: str, ru: str, en: str, data: Optional[str] = None):
        self.code, self.message, self.data = code, {"uz": uz, "ru": ru, "en": en}, data


def _order_not_found() -> PaymeError:
    return PaymeError(-31050, "Buyurtma topilmadi", "Заказ не найден", "Order not found", "order_id")


def _not_payable() -> PaymeError:
    return PaymeError(-31051, "Buyurtma to'lash uchun yaroqsiz", "Заказ нельзя оплатить", "Order cannot be paid", "order_id")


def _bad_amount() -> PaymeError:
    return PaymeError(-31001, "Noto'g'ri summa", "Неверная сумма", "Wrong amount")


def _cannot_perform() -> PaymeError:
    return PaymeError(-31008, "Amalni bajarib bo'lmaydi", "Невозможно выполнить операцию", "Cannot perform the operation")


def _tx_not_found() -> PaymeError:
    return PaymeError(-31003, "Tranzaksiya topilmadi", "Транзакция не найдена", "Transaction not found")


def _authorized(request: Request) -> bool:
    s = get_settings()
    key = s.payme_test_key if s.payme_test_mode else s.payme_key
    if not key:
        return False  # never accept an empty key
    header = request.headers.get("authorization", "")
    if not header.startswith("Basic "):
        return False
    try:
        decoded = base64.b64decode(header[6:], validate=True).decode()
    except Exception:
        return False
    return svc.safe_equal(decoded, f"Paycom:{key}")


async def _order(db: AsyncSession, params: dict) -> Payment:
    account = params.get("account")
    order_id = account.get("order_id") if isinstance(account, dict) else None
    payment = await svc.get_payment(db, str(order_id) if order_id else None)
    if payment is None or payment.provider != "payme":
        raise _order_not_found()
    return payment


def _check_amount(payment: Payment, params: dict) -> None:
    amount = params.get("amount")
    if not isinstance(amount, int) or amount != payment.amount * 100:  # Payme sends tiyin
        raise _bad_amount()


async def _by_trans_id(db: AsyncSession, trans_id: Any) -> Payment:
    if not isinstance(trans_id, str) or not trans_id:
        raise _tx_not_found()
    payment = (
        await db.execute(select(Payment).where(Payment.provider == "payme", Payment.provider_trans_id == trans_id))
    ).scalar_one_or_none()
    if payment is None:
        raise _tx_not_found()
    return payment


def _timed_out(payment: Payment) -> bool:
    return svc.now_ms() - (payment.provider_create_time or 0) > TX_TIMEOUT_MS


async def _cancel_stale(db: AsyncSession, payment: Payment) -> None:
    payment.state, payment.status, payment.cancel_time, payment.cancel_reason = -1, "cancelled", svc.now_ms(), 4
    await db.commit()


# ------------------------------------------------------------------- methods
async def check_perform(db: AsyncSession, params: dict) -> dict:
    payment = await _order(db, params)
    if payment.status != "pending" or payment.state not in (0,):
        raise _not_payable()
    _check_amount(payment, params)
    return {"allow": True}


async def create_transaction(db: AsyncSession, params: dict) -> dict:
    trans_id = params.get("id")
    if not isinstance(trans_id, str) or not isinstance(params.get("time"), int):
        raise _cannot_perform()
    existing = (
        await db.execute(select(Payment).where(Payment.provider == "payme", Payment.provider_trans_id == trans_id))
    ).scalar_one_or_none()
    if existing is not None:
        if existing.state != 1:
            raise _cannot_perform()
        if _timed_out(existing):
            await _cancel_stale(db, existing)
            raise _cannot_perform()
        return _created(existing)

    payment = await _order(db, params)
    if payment.status != "pending":
        raise _not_payable()
    if payment.state != 0:  # another Payme transaction already holds this order
        raise PaymeError(-31099, "Buyurtma band", "Заказ занят другой транзакцией", "Order is held by another transaction", "order_id")
    _check_amount(payment, params)
    payment.provider_trans_id, payment.provider_create_time, payment.state = trans_id, params["time"], 1
    try:
        await db.commit()
    except IntegrityError:  # the same id arrived twice at once
        await db.rollback()
        raise _cannot_perform() from None
    return _created(payment)


def _created(p: Payment) -> dict:
    return {"create_time": p.provider_create_time, "transaction": p.id, "state": p.state}


async def perform_transaction(db: AsyncSession, params: dict) -> dict:
    payment = await _by_trans_id(db, params.get("id"))
    if payment.state == 2:
        return _performed(payment)
    if payment.state != 1:
        raise _cannot_perform()
    if _timed_out(payment):
        await _cancel_stale(db, payment)
        raise _cannot_perform()
    pid = payment.id
    if await svc.claim_performed(db, pid, perform_time=svc.now_ms()):
        await db.refresh(payment)
        await svc.grant(db, payment)
    await db.commit()
    await db.refresh(payment)
    return _performed(payment)


def _performed(p: Payment) -> dict:
    return {"transaction": p.id, "perform_time": p.perform_time, "state": p.state}


async def cancel_transaction(db: AsyncSession, params: dict) -> dict:
    payment = await _by_trans_id(db, params.get("id"))
    reason = params.get("reason")
    if payment.state in (-1, -2):
        return _cancelled(payment)
    pid, was_paid = payment.id, payment.state == 2
    result = await db.execute(
        update(Payment).where(Payment.id == pid, Payment.state == payment.state)
        .values(state=-2 if was_paid else -1, status="refunded" if was_paid else "cancelled",
                cancel_time=svc.now_ms(), cancel_reason=reason if isinstance(reason, int) else None)
    )
    if result.rowcount == 1 and was_paid:
        await db.refresh(payment)
        await svc.revoke(db, payment)
    await db.commit()
    await db.refresh(payment)
    return _cancelled(payment)


def _cancelled(p: Payment) -> dict:
    return {"transaction": p.id, "cancel_time": p.cancel_time, "state": p.state}


async def check_transaction(db: AsyncSession, params: dict) -> dict:
    p = await _by_trans_id(db, params.get("id"))
    return {
        "create_time": p.provider_create_time, "perform_time": p.perform_time or 0, "cancel_time": p.cancel_time or 0,
        "transaction": p.id, "state": p.state, "reason": p.cancel_reason,
    }


async def get_statement(db: AsyncSession, params: dict) -> dict:
    start, end = params.get("from"), params.get("to")
    if not isinstance(start, int) or not isinstance(end, int):
        raise _cannot_perform()
    rows = (
        await db.execute(
            select(Payment).where(
                Payment.provider == "payme", Payment.state != 0,
                Payment.provider_create_time >= start, Payment.provider_create_time <= end,
            ).order_by(Payment.provider_create_time)
        )
    ).scalars().all()
    return {
        "transactions": [
            {"id": p.provider_trans_id, "time": p.provider_create_time, "amount": p.amount * 100, "account": {"order_id": p.id},
             "create_time": p.provider_create_time, "perform_time": p.perform_time or 0, "cancel_time": p.cancel_time or 0,
             "transaction": p.id, "state": p.state, "reason": p.cancel_reason}
            for p in rows
        ]
    }


METHODS = {
    "CheckPerformTransaction": check_perform,
    "CreateTransaction": create_transaction,
    "PerformTransaction": perform_transaction,
    "CancelTransaction": cancel_transaction,
    "CheckTransaction": check_transaction,
    "GetStatement": get_statement,
}


def _error(rid: Any, e: PaymeError) -> dict:
    err: dict[str, Any] = {"code": e.code, "message": e.message}
    if e.data:
        err["data"] = e.data
    return {"jsonrpc": "2.0", "id": rid, "error": err}


@router.post("/payme", include_in_schema=False)
async def payme_endpoint(request: Request, db: DbSession) -> dict:
    try:
        body = await request.json()
    except Exception:
        return _error(None, PaymeError(-32700, "Noto'g'ri JSON", "Ошибка разбора JSON", "Parse error"))
    rid = body.get("id") if isinstance(body, dict) else None
    if not isinstance(body, dict):
        return _error(rid, PaymeError(-32600, "Noto'g'ri so'rov", "Неверный запрос", "Invalid request"))
    if not _authorized(request):
        return _error(rid, PaymeError(-32504, "Ruxsat yo'q", "Недостаточно привилегий", "Insufficient privilege to perform this method"))
    handler = METHODS.get(str(body.get("method")))
    params = body.get("params")
    if handler is None:
        return _error(rid, PaymeError(-32601, "Metod topilmadi", "Метод не найден", "Method not found"))
    if not isinstance(params, dict):
        return _error(rid, PaymeError(-32600, "Noto'g'ri so'rov", "Неверный запрос", "Invalid request"))
    try:
        return {"jsonrpc": "2.0", "id": rid, "result": await handler(db, params)}
    except PaymeError as e:
        await db.rollback()
        return _error(rid, e)
    except Exception:
        logger.exception("Payme %s failed", body.get("method"))
        await db.rollback()
        return _error(rid, PaymeError(-32400, "Ichki xato", "Внутренняя ошибка", "Internal error"))
