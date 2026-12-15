from __future__ import annotations
"""Сповіщення: єдиний список актуального, що потребує уваги — заявки, сигнали, помилки bridge.
Агрегується на льоту (без окремої таблиці). «Непрочитані» клієнт рахує по last_seen."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user, has_section
from app.core.db import get_db
from app.models import BridgeCommand, Client, CommandStatus, Request, RequestStatus, ShopCustomer, ShopDeposit, ShopOrder, User, UserNotification
from app.services import signals as signals_svc

router = APIRouter(prefix="/api", tags=["notifications"])


class Notification(BaseModel):
    type: str
    severity: str  # info | warning | danger
    title: str
    message: str
    link: str | None = None
    created_at: datetime


class Notifications(BaseModel):
    count: int
    items: list[Notification]


@router.get("/notifications", response_model=Notifications)
def notifications(db: Session = Depends(get_db), _: User = Depends(current_user)):
    items: list[Notification] = []

    # відкриті заявки
    reqs = db.scalars(
        select(Request).where(Request.status.in_((RequestStatus.new, RequestStatus.proposed)))
        .order_by(Request.created_at.desc()).limit(50)
    ).all()
    names = dict(db.execute(select(Client.id, Client.name)).all())
    for r in reqs:
        proposed = len(r.proposed_account_ids or [])
        items.append(Notification(
            type="request", severity="warning" if r.status == RequestStatus.proposed else "info",
            title=f"Заявка: {names.get(r.client_id, '—')}",
            message=(r.raw_text or "")[:120] + (f" · підібрано {proposed}" if proposed else ""),
            link="/requests", created_at=r.created_at,
        ))

    # сигнали (перевірка 24г, проблемні оголошення, нульовий спенд, баланси, звірка FBM, clover/bridge офлайн)
    now = datetime.now(timezone.utc)
    for s in signals_svc.compute(db):
        link = f"/accounts/{s.account_id}" if s.account_id else ("/buyers" if s.type in ("low_balance", "team_low_balance", "fbm_discrepancy") else None)
        items.append(Notification(
            type=f"signal:{s.type}", severity=s.severity,
            title=s.code or "Сигнал", message=s.message,
            link=link, created_at=now,
        ))

    # помилки bridge за добу
    since = now - timedelta(hours=24)
    errs = db.scalars(
        select(BridgeCommand).where(BridgeCommand.status == CommandStatus.error, BridgeCommand.done_at >= since)
        .order_by(BridgeCommand.done_at.desc()).limit(20)
    ).all()
    for c in errs:
        items.append(Notification(
            type="bridge_error", severity="danger", title="AdsPower: помилка",
            message=f"{c.command}: {(c.result or {}).get('error', '')}"[:160],
            link=None, created_at=c.done_at or now,
        ))

    # замовлення, продажі та поповнення USDT з магазину за 48 годин
    if has_section(_, "shop"):
        shop_since = now - timedelta(hours=48)
        shop_orders = db.scalars(
            select(ShopOrder)
            .where(ShopOrder.created_at >= shop_since)
            .order_by(ShopOrder.created_at.desc())
            .limit(25)
        ).all()
        for o in shop_orders:
            num = f"#{o.order_number}" if o.order_number else ""
            if o.delivery_status == "failed":
                sev = "danger"
                title = f"Магазин: помилка видачі {num}".strip()
            elif o.status == "new":
                sev = "warning"
                title = f"Магазин: нове замовлення {num} (+{float(o.total):.2f} $)".strip()
            else:
                sev = "success"
                title = f"Магазин: продаж {num} (+{float(o.total):.2f} $)".strip()
            buyer = o.contact or o.buyer or "покупець"
            items.append(Notification(
                type="shop_order",
                severity=sev,
                title=title,
                message=f"{o.title} × {o.qty} шт. · {buyer}",
                link="/store/orders",
                created_at=o.created_at,
            ))

        shop_deps = db.scalars(
            select(ShopDeposit)
            .where(ShopDeposit.created_at >= shop_since, ShopDeposit.status.in_(["pending", "paid", "manual"]))
            .order_by(ShopDeposit.created_at.desc())
            .limit(20)
        ).all()
        if shop_deps:
            c_ids = list({d.customer_id for d in shop_deps})
            custs = {c.id: c for c in db.scalars(select(ShopCustomer).where(ShopCustomer.id.in_(c_ids))).all()}
            for d in shop_deps:
                c = custs.get(d.customer_id)
                who = (f"@{c.username}" if c and c.username else (c.first_name if c and c.first_name else (f"tg:{c.telegram_id}" if c else "покупець")))
                if d.status in ("paid", "manual"):
                    items.append(Notification(
                        type="shop_payment",
                        severity="success",
                        title=f"Оплата +{float(d.base_amount):.2f} USDT ({d.network})",
                        message=f"Баланс поповнено · {who}",
                        link="/store/customers",
                        created_at=d.paid_at or d.created_at,
                    ))
                elif d.expires_at > now:
                    items.append(Notification(
                        type="shop_deposit_pending",
                        severity="warning",
                        title=f"Заявка на оплату {float(d.exact_amount):.2f} USDT ({d.network})",
                        message=f"Очікує переказ · {who}",
                        link="/store/customers",
                        created_at=d.created_at,
                    ))

    personal = db.scalars(
        select(UserNotification)
        .where(UserNotification.user_id == _.id)
        .order_by(UserNotification.created_at.desc())
        .limit(30)
    ).all()
    for n in personal:
        items.append(Notification(
            type=n.kind,
            severity="warning" if n.kind == "task_assigned" else "info",
            title=n.title,
            message=n.message,
            link=n.link or "/tasks",
            created_at=n.created_at,
        ))

    items.sort(key=lambda n: n.created_at, reverse=True)
    return Notifications(count=len(items), items=items[:100])
