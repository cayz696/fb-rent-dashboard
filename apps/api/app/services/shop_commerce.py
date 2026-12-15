from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import make_token, read_token
from app.models import ShopAccount, ShopCustomer, ShopDeposit, ShopLedger, ShopLoginToken, ShopOffer, ShopOrder
from app.services.shop_telegram import notify_admin, send_order_document, send_tg_message
from app.services.shop_vault import open_secret

SHOP_COOKIE = "sp_shop_session"
SHOP_PURPOSE = "shop_customer"
START_ORDER_NUMBER = 10001


def make_customer_token(customer_id: uuid.UUID) -> str:
    return make_token(customer_id, SHOP_PURPOSE, timedelta(days=30))


def read_customer_token(token: str | None) -> uuid.UUID | None:
    if not token:
        return None
    return read_token(token, SHOP_PURPOSE)


def upsert_customer(db: Session, telegram_id: int, username: str = "", first_name: str = "") -> ShopCustomer:
    now = datetime.now(timezone.utc)
    customer = db.scalar(select(ShopCustomer).where(ShopCustomer.telegram_id == telegram_id))
    clean_user = (username or "").strip().lstrip("@")[:128]
    clean_name = (first_name or "").strip()[:128]
    if customer:
        if clean_user:
            customer.username = clean_user
        if clean_name:
            customer.first_name = clean_name
        customer.last_seen_at = now
    else:
        customer = ShopCustomer(
            telegram_id=telegram_id,
            username=clean_user,
            first_name=clean_name,
            balance=Decimal("0.00"),
            total_spent=Decimal("0.00"),
            orders_count=0,
            last_seen_at=now,
        )
        db.add(customer)
    db.flush()
    return customer


def create_login_token(db: Session) -> ShopLoginToken:
    now = datetime.now(timezone.utc)
    token = secrets.token_urlsafe(24)
    row = ShopLoginToken(
        token=token,
        status="pending",
        expires_at=now + timedelta(minutes=15),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def confirm_login_token(db: Session, token: str, telegram_id: int, username: str = "", first_name: str = "") -> ShopCustomer | None:
    now = datetime.now(timezone.utc)
    row = db.get(ShopLoginToken, token)
    if not row or row.status != "pending" or row.expires_at < now:
        return None
    customer = upsert_customer(db, telegram_id, username=username, first_name=first_name)
    row.customer_id = customer.id
    row.status = "confirmed"
    db.commit()
    return customer


def _next_order_number(db: Session) -> int:
    current = db.scalar(select(func.max(ShopOrder.order_number)))
    return max(START_ORDER_NUMBER, int(current or 0) + 1)


def _recount_offer(db: Session, offer: ShopOffer) -> int:
    stock = int(
        db.scalar(
            select(func.count())
            .select_from(ShopAccount)
            .where(ShopAccount.offer_id == offer.id, ShopAccount.status == "available")
        )
        or 0
    )
    offer.stock = stock
    return stock


def checkout_order(db: Session, customer_id: uuid.UUID, offer_id: uuid.UUID, qty: int) -> tuple[ShopOrder, list[str]]:
    """Атомарна покупка: блокує баланс і вільні акаунти, списує, прив'язує і відправляє файл у Telegram."""
    if qty < 1 or qty > 500:
        raise HTTPException(422, "Некорректное количество")

    customer = db.scalar(select(ShopCustomer).where(ShopCustomer.id == customer_id).with_for_update())
    if not customer:
        raise HTTPException(401, "Покупатель не найден")

    offer = db.get(ShopOffer, offer_id)
    if not offer or not offer.active:
        raise HTTPException(404, "Позиция не найдена")

    unit_price = Decimal(str(offer.price)).quantize(Decimal("0.01"))
    total = (unit_price * Decimal(qty)).quantize(Decimal("0.01"))

    if Decimal(str(customer.balance)) < total:
        missing = (total - Decimal(str(customer.balance))).quantize(Decimal("0.01"))
        raise HTTPException(402, f"Недостаточно средств на балансе. Не хватает {missing} USDT")

    accounts = list(
        db.scalars(
            select(ShopAccount)
            .where(ShopAccount.offer_id == offer.id, ShopAccount.status == "available")
            .order_by(ShopAccount.created_at.asc())
            .limit(qty)
            .with_for_update(skip_locked=True)
        ).all()
    )
    if len(accounts) < qty:
        raise HTTPException(409, f"В наличии только {len(accounts)} шт. Измените количество.")

    now = datetime.now(timezone.utc)
    order_number = _next_order_number(db)
    contact = f"@{customer.username}" if customer.username else f"tg:{customer.telegram_id}"
    buyer_label = customer.first_name or contact

    order = ShopOrder(
        order_number=order_number,
        offer_id=offer.id,
        customer_id=customer.id,
        title=offer.title,
        geo=offer.geo,
        qty=qty,
        price=unit_price,
        total=total,
        buyer=buyer_label,
        contact=contact,
        note="",
        status="done",
        delivery_status="pending",
    )
    db.add(order)
    db.flush()

    decrypted_lines: list[str] = []
    for acc in accounts:
        acc.status = "sold"
        acc.order_id = order.id
        acc.sold_at = now
        decrypted_lines.append(open_secret(acc.payload))

    new_balance = (Decimal(str(customer.balance)) - total).quantize(Decimal("0.01"))
    customer.balance = new_balance
    customer.total_spent = (Decimal(str(customer.total_spent)) + total).quantize(Decimal("0.01"))
    customer.orders_count = int(customer.orders_count or 0) + 1
    customer.last_seen_at = now

    db.add(
        ShopLedger(
            customer_id=customer.id,
            kind="purchase",
            amount=-total,
            balance_after=new_balance,
            ref_id=str(order.id),
            note=f"Заказ #{order_number}: {offer.title} × {qty}",
        )
    )

    new_stock = _recount_offer(db, offer)
    db.commit()
    db.refresh(order)

    sent, msg_id = send_order_document(
        telegram_id=customer.telegram_id,
        order_number=order_number,
        title=offer.title,
        qty=qty,
        total=float(total),
        lines=decrypted_lines,
    )
    order.delivery_status = "sent" if sent else "failed"
    if sent:
        order.delivered_at = datetime.now(timezone.utc)
        order.tg_message_id = msg_id
    db.commit()
    db.refresh(order)

    notify_admin(
        f"🛒 <b>Новый заказ #{order_number}</b>\n"
        f"Позиция: {offer.title}\n"
        f"Кол-во: <b>{qty} шт.</b> · Сумма: <b>{float(total):.2f} USDT</b>\n"
        f"Покупатель: {buyer_label} ({contact})\n"
        f"Доставка в TG: {'✅ отправлен' if sent else '⚠️ ошибка (нужен повтор)'}\n"
        f"Остаток позиции: <b>{new_stock} шт.</b>"
    )
    return order, decrypted_lines


def get_order_lines(db: Session, order: ShopOrder) -> list[str]:
    rows = db.scalars(
        select(ShopAccount)
        .where(ShopAccount.order_id == order.id)
        .order_by(ShopAccount.sold_at.asc(), ShopAccount.created_at.asc())
    ).all()
    return [open_secret(row.payload) for row in rows]


def resend_order_delivery(db: Session, order: ShopOrder) -> bool:
    if not order.customer_id:
        raise HTTPException(400, "У этого заказа нет привязанного Telegram-покупателя")
    customer = db.get(ShopCustomer, order.customer_id)
    if not customer:
        raise HTTPException(404, "Покупатель не найден")
    lines = get_order_lines(db, order)
    if not lines:
        raise HTTPException(400, "К этому заказу не привязаны аккаунты для выдачи")
    order_number = int(order.order_number or 0)
    sent, msg_id = send_order_document(
        telegram_id=customer.telegram_id,
        order_number=order_number,
        title=order.title,
        qty=order.qty,
        total=float(order.total),
        lines=lines,
    )
    order.delivery_status = "sent" if sent else "failed"
    if sent:
        order.delivered_at = datetime.now(timezone.utc)
        order.tg_message_id = msg_id
    db.commit()
    return sent


def refund_order(db: Session, order: ShopOrder, note: str = "") -> ShopOrder:
    if order.refunded_at is not None:
        raise HTTPException(409, "Возврат по этому заказу уже выполнен")
    if not order.customer_id:
        raise HTTPException(400, "Нельзя вернуть на баланс: заказ без Telegram-покупателя")
    customer = db.scalar(select(ShopCustomer).where(ShopCustomer.id == order.customer_id).with_for_update())
    if not customer:
        raise HTTPException(404, "Покупатель не найден")

    refund_amount = Decimal(str(order.total)).quantize(Decimal("0.01"))
    new_balance = (Decimal(str(customer.balance)) + refund_amount).quantize(Decimal("0.01"))
    customer.balance = new_balance
    order.status = "cancelled"
    order.refunded_at = datetime.now(timezone.utc)
    if note:
        order.note = f"{order.note}\nВозврат: {note}".strip()

    db.add(
        ShopLedger(
            customer_id=customer.id,
            kind="refund",
            amount=refund_amount,
            balance_after=new_balance,
            ref_id=str(order.id),
            note=note or f"Возврат по заказу #{order.order_number or ''}",
        )
    )
    db.commit()
    db.refresh(order)

    send_tg_message(
        customer.telegram_id,
        f"♻️ <b>Возврат по заказу #{order.order_number or ''}</b>\n"
        f"На ваш баланс возвращено <b>+{float(refund_amount):.2f} USDT</b>.\n"
        f"Текущий баланс: <b>{float(new_balance):.2f} USDT</b>",
    )
    return order


def adjust_customer_balance(db: Session, customer_id: uuid.UUID, delta: Decimal, note: str = "") -> ShopCustomer:
    customer = db.scalar(select(ShopCustomer).where(ShopCustomer.id == customer_id).with_for_update())
    if not customer:
        raise HTTPException(404, "Покупатель не найден")
    amount = delta.quantize(Decimal("0.01"))
    new_balance = (Decimal(str(customer.balance)) + amount).quantize(Decimal("0.01"))
    if new_balance < Decimal("0.00"):
        raise HTTPException(400, "Баланс не может стать отрицательным")
    customer.balance = new_balance
    db.add(
        ShopLedger(
            customer_id=customer.id,
            kind="manual_adjust",
            amount=amount,
            balance_after=new_balance,
            note=note.strip() or "Ручная корректировка баланса",
        )
    )
    db.commit()
    db.refresh(customer)
    if amount > 0:
        send_tg_message(
            customer.telegram_id,
            f"💰 <b>Баланс пополнен на +{float(amount):.2f} USDT</b>\n"
            f"Текущий баланс: <b>{float(new_balance):.2f} USDT</b>",
        )
    return customer


def build_analytics(db: Session, days: int = 30, low_stock_threshold: int = 5) -> dict:
    now = datetime.now(timezone.utc)
    since = now - timedelta(days=days) if days > 0 else None

    order_q = select(ShopOrder).where(ShopOrder.status != "cancelled")
    refund_q = select(ShopOrder).where(ShopOrder.refunded_at.is_not(None))
    deposit_q = select(ShopDeposit).where(ShopDeposit.status.in_(["paid", "manual"]))
    if since is not None:
        order_q = order_q.where(ShopOrder.created_at >= since)
        refund_q = refund_q.where(ShopOrder.refunded_at >= since)
        deposit_q = deposit_q.where(ShopDeposit.paid_at >= since)

    orders = list(db.scalars(order_q).all())
    refunds = list(db.scalars(refund_q).all())
    deposits = list(db.scalars(deposit_q).all())

    revenue = sum(float(o.total) for o in orders)
    units_sold = sum(int(o.qty) for o in orders)
    orders_count = len(orders)
    avg_check = round(revenue / orders_count, 2) if orders_count else 0.0
    deposits_sum = sum(float(d.base_amount) for d in deposits)
    refunds_sum = sum(float(r.total) for r in refunds)

    customers_total = int(db.scalar(select(func.count()).select_from(ShopCustomer)) or 0)
    customers_balance = float(db.scalar(select(func.coalesce(func.sum(ShopCustomer.balance), 0))) or 0)

    # Daily series
    daily_map: dict[str, dict] = {}
    span = min(days if days > 0 else 30, 90)
    for i in range(span - 1, -1, -1):
        d = (now - timedelta(days=i)).strftime("%Y-%m-%d")
        daily_map[d] = {"date": d, "revenue": 0.0, "deposits": 0.0, "orders": 0}
    for o in orders:
        key = o.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        if key in daily_map:
            daily_map[key]["revenue"] = round(daily_map[key]["revenue"] + float(o.total), 2)
            daily_map[key]["orders"] += 1
    for dep in deposits:
        ts = dep.paid_at or dep.created_at
        key = ts.astimezone(timezone.utc).strftime("%Y-%m-%d")
        if key in daily_map:
            daily_map[key]["deposits"] = round(daily_map[key]["deposits"] + float(dep.base_amount), 2)

    # Top offers and GEO
    by_offer: dict[str, dict] = {}
    by_geo: dict[str, dict] = {}
    for o in orders:
        entry = by_offer.setdefault(o.title, {"title": o.title, "geo": o.geo, "qty": 0, "revenue": 0.0, "orders": 0})
        entry["qty"] += int(o.qty)
        entry["revenue"] = round(entry["revenue"] + float(o.total), 2)
        entry["orders"] += 1

        g = by_geo.setdefault(o.geo or "Другое", {"geo": o.geo or "Другое", "qty": 0, "revenue": 0.0, "orders": 0})
        g["qty"] += int(o.qty)
        g["revenue"] = round(g["revenue"] + float(o.total), 2)
        g["orders"] += 1

    # Low stock active offers
    offers = list(db.scalars(select(ShopOffer).where(ShopOffer.active.is_(True))).all())
    stock_rows = db.execute(
        select(ShopAccount.offer_id, func.count())
        .where(ShopAccount.status == "available")
        .group_by(ShopAccount.offer_id)
    ).all()
    stock_map = {oid: int(cnt) for oid, cnt in stock_rows}
    low_stock = [
        {"id": str(o.id), "title": o.title, "geo": o.geo, "stock": stock_map.get(o.id, 0), "price": float(o.price)}
        for o in offers
        if stock_map.get(o.id, 0) <= low_stock_threshold
    ]
    low_stock.sort(key=lambda x: x["stock"])

    return {
        "days": days,
        "revenue": round(revenue, 2),
        "deposits": round(deposits_sum, 2),
        "refunds": round(refunds_sum, 2),
        "orders_count": orders_count,
        "units_sold": units_sold,
        "avg_check": avg_check,
        "customers_total": customers_total,
        "customers_balance": round(customers_balance, 2),
        "daily": list(daily_map.values()),
        "top_offers": sorted(by_offer.values(), key=lambda x: x["revenue"], reverse=True)[:10],
        "by_geo": sorted(by_geo.values(), key=lambda x: x["revenue"], reverse=True)[:10],
        "low_stock": low_stock[:15],
    }
