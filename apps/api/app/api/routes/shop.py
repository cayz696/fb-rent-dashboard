from __future__ import annotations

import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import PlainTextResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import can_write, current_user, has_section
from app.core.config import settings
from app.core.db import get_db
from app.models import ShopAccount, ShopCustomer, ShopDeposit, ShopLoginToken, ShopOffer, ShopOrder, User
from app.schemas.api import (
    ShopAccountList,
    ShopAccountOut,
    ShopAccountsIn,
    ShopAccountsResult,
    ShopBalanceAdjustIn,
    ShopCheckoutIn,
    ShopCustomerOut,
    ShopDepositConfirmIn,
    ShopDepositIn,
    ShopDepositOut,
    ShopOfferIn,
    ShopOfferOut,
    ShopOrderIn,
    ShopOrderOut,
    ShopOrderPatch,
    ShopOrderSummary,
    ShopRefundIn,
    ShopSettingsIn,
    ShopWebAppAuthIn,
)
from app.services.shop_commerce import (
    SHOP_COOKIE,
    adjust_customer_balance,
    build_analytics,
    checkout_order,
    create_login_token,
    get_order_lines,
    make_customer_token,
    read_customer_token,
    refund_order,
    resend_order_delivery,
    upsert_customer,
)
from app.services.shop_payments import (
    available_networks,
    create_deposit,
    credit_deposit,
    get_shop_settings,
    poll_blockchain_deposits,
    save_shop_settings,
)
from app.services.shop_telegram import broadcast_restock, validate_webapp_init_data
from app.services.shop_vault import delivery_line, mask_login, parse_account_line, seal

router = APIRouter(prefix="/api/shop", tags=["shop"])

CATEGORIES = {"facebook-ads", "autoreg", "fp", "bm", "rk"}
ORDER_STATUSES = {"new", "work", "done", "cancelled"}
_SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_FLAG = re.compile(r"[\U0001F1E6-\U0001F1FF]")


def _out(row: ShopOffer, stock: int | None = None) -> ShopOfferOut:
    return ShopOfferOut(
        id=row.id,
        slug=row.slug,
        category=row.category,
        title=row.title,
        geo=row.geo,
        price=float(row.price),
        stock=row.stock if stock is None else stock,
        tags=list(row.tags or []),
        active=row.active,
        created_at=row.created_at,
    )


def _available(db: Session, offer_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not offer_ids:
        return {}
    rows = db.execute(
        select(ShopAccount.offer_id, func.count())
        .where(ShopAccount.offer_id.in_(offer_ids), ShopAccount.status == "available")
        .group_by(ShopAccount.offer_id)
    ).all()
    return {offer_id: int(count) for offer_id, count in rows}


def _listed(db: Session, rows: list[ShopOffer]) -> list[ShopOfferOut]:
    counts = _available(db, [row.id for row in rows])
    return [_out(row, counts.get(row.id, 0)) for row in rows]


def _recount(db: Session, offer: ShopOffer) -> int:
    stock = int(
        db.scalar(
            select(func.count()).select_from(ShopAccount).where(
                ShopAccount.offer_id == offer.id, ShopAccount.status == "available"
            )
        )
        or 0
    )
    offer.stock = stock
    return stock


def _clean_tags(tags: list[str]) -> list[str]:
    out: list[str] = []
    for tag in tags:
        item = tag.strip()
        if item and item not in out:
            out.append(item[:32])
        if len(out) == 8:
            break
    return out


def _slug_for(db: Session, title: str, requested: str | None, current: uuid.UUID | None = None) -> str:
    raw = (requested or "").strip().lower()
    if raw:
        if not _SLUG.fullmatch(raw) or not 2 <= len(raw) <= 64:
            raise HTTPException(422, "Адреса позиції: латиниця, цифри і дефіс")
        taken = db.scalar(select(ShopOffer.id).where(ShopOffer.slug == raw, ShopOffer.id != current))
        if taken:
            raise HTTPException(409, "Така адреса вже є")
        return raw
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:40] or "lot"
    if not _SLUG.fullmatch(base):
        base = "lot"
    slug = base
    n = 2
    while db.scalar(select(ShopOffer.id).where(ShopOffer.slug == slug, ShopOffer.id != current)):
        slug = f"{base[:36]}-{n}"
        n += 1
    return slug


def _norm_title(title: str) -> str:
    return re.sub(r"\s+", " ", _FLAG.sub("", title)).strip().casefold()


def _ensure_unique_title(db: Session, title: str, current: uuid.UUID | None) -> None:
    norm = _norm_title(title)
    rows = db.scalars(select(ShopOffer).where(ShopOffer.id != current)).all()
    for other in rows:
        if _norm_title(other.title) == norm:
            raise HTTPException(409, f"Така назва вже є: {other.title}")


def _apply(row: ShopOffer, body: ShopOfferIn, db: Session, current: uuid.UUID | None) -> None:
    if body.category not in CATEGORIES:
        raise HTTPException(422, "Невідомий розділ")
    _ensure_unique_title(db, body.title, current)
    row.slug = _slug_for(db, body.title, body.slug, current)
    row.category = body.category
    row.title = body.title.strip()
    row.geo = body.geo.strip()
    row.price = body.price
    row.tags = _clean_tags(body.tags)
    row.active = body.active


def shop_reader(user: User = Depends(current_user)) -> User:
    if not has_section(user, "shop"):
        raise HTTPException(403, "Немає доступу до магазину")
    return user


def shop_writer(user: User = Depends(can_write)) -> User:
    if not has_section(user, "shop"):
        raise HTTPException(403, "Немає доступу до магазину")
    return user


@router.get("/offers", response_model=list[ShopOfferOut])
def public_offers(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(ShopOffer).where(ShopOffer.active.is_(True)).order_by(ShopOffer.sort_order, ShopOffer.created_at)
    ).all()
    return _listed(db, list(rows))


@router.get("/manage", response_model=list[ShopOfferOut])
def manage_offers(db: Session = Depends(get_db), _: User = Depends(shop_reader)):
    rows = db.scalars(select(ShopOffer).order_by(ShopOffer.sort_order, ShopOffer.created_at)).all()
    return _listed(db, list(rows))


@router.post("/offers", response_model=ShopOfferOut, status_code=201)
def create_offer(body: ShopOfferIn, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    row = ShopOffer(
        slug="lot",
        category=body.category,
        title=body.title.strip(),
        geo=body.geo.strip(),
        price=body.price,
        stock=body.stock,
        tags=[],
        sort_order=int(db.scalar(select(func.coalesce(func.max(ShopOffer.sort_order), 0))) or 0) + 1,
    )
    db.add(row)
    _apply(row, body, db, None)
    row.stock = 0
    db.commit()
    db.refresh(row)
    return _out(row)


@router.patch("/offers/{offer_id}", response_model=ShopOfferOut)
def update_offer(offer_id: uuid.UUID, body: ShopOfferIn, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    row = db.get(ShopOffer, offer_id)
    if not row:
        raise HTTPException(404, "Позицію не знайдено")
    _apply(row, body, db, row.id)
    db.commit()
    db.refresh(row)
    return _out(row, _available(db, [row.id]).get(row.id, 0))


@router.delete("/offers/{offer_id}", status_code=204)
def delete_offer(offer_id: uuid.UUID, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    row = db.get(ShopOffer, offer_id)
    if not row:
        raise HTTPException(404, "Позицію не знайдено")
    db.delete(row)
    db.commit()


@router.get("/offers/{offer_id}/accounts", response_model=ShopAccountList)
def list_accounts(offer_id: uuid.UUID, db: Session = Depends(get_db), _: User = Depends(shop_reader)):
    offer = db.get(ShopOffer, offer_id)
    if not offer:
        raise HTTPException(404, "Позицію не знайдено")
    total = int(
        db.scalar(select(func.count()).select_from(ShopAccount).where(ShopAccount.offer_id == offer.id)) or 0
    )
    rows = db.scalars(
        select(ShopAccount)
        .where(ShopAccount.offer_id == offer.id)
        .order_by(ShopAccount.created_at.desc())
        .limit(300)
    ).all()
    stock = int(
        db.scalar(
            select(func.count()).select_from(ShopAccount).where(
                ShopAccount.offer_id == offer.id, ShopAccount.status == "available"
            )
        )
        or 0
    )
    return ShopAccountList(
        stock=stock,
        total=total,
        items=[
            ShopAccountOut(
                id=row.id,
                login=mask_login(row.login),
                fb_user_id=row.fb_user_id,
                status=row.status,
                created_at=row.created_at,
            )
            for row in rows
        ],
    )


@router.post("/offers/{offer_id}/accounts", response_model=ShopAccountsResult)
def add_accounts(offer_id: uuid.UUID, body: ShopAccountsIn, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    offer = db.get(ShopOffer, offer_id)
    if not offer:
        raise HTTPException(404, "Позицію не знайдено")
    lines = body.text.splitlines()
    if len(lines) > 500:
        raise HTTPException(422, "Не більше 500 рядків за раз")
    added = 0
    duplicates = 0
    errors: list[str] = []
    seen: set[str] = set()
    for index, line in enumerate(lines, start=1):
        try:
            parsed = parse_account_line(line)
        except ValueError as exc:
            errors.append(f"Рядок {index}: {exc}")
            continue
        if parsed is None:
            continue
        fb_user_id = parsed[4]
        if fb_user_id in seen or db.scalar(select(ShopAccount.id).where(ShopAccount.fb_user_id == fb_user_id)):
            duplicates += 1
            continue
        seen.add(fb_user_id)
        db.add(ShopAccount(
            offer_id=offer.id,
            login=parsed[0],
            fb_user_id=fb_user_id,
            payload=seal(delivery_line(parsed)),
            status="available",
        ))
        added += 1
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Такий профіль уже є")
    stock = _recount(db, offer)
    db.commit()
    if added > 0 and offer.active:
        cfg = get_shop_settings(db)
        if cfg.get("notify_restock", True):
            tg_ids = list(db.scalars(select(ShopCustomer.telegram_id)).all())
            broadcast_restock(
                telegram_ids=tg_ids,
                offer_id=str(offer.id),
                offer_slug=offer.slug,
                title=offer.title,
                geo=offer.geo,
                price=float(offer.price),
                added=added,
                stock=stock,
                webapp_url=str(cfg.get("webapp_url") or ""),
            )
    return ShopAccountsResult(added=added, duplicates=duplicates, errors=errors[:20], stock=stock)


@router.delete("/offers/{offer_id}/accounts/{account_id}", status_code=204)
def delete_account(
    offer_id: uuid.UUID,
    account_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(shop_writer),
):
    row = db.get(ShopAccount, account_id)
    if not row or row.offer_id != offer_id:
        raise HTTPException(404, "Акаунт не знайдено")
    if row.status != "available":
        raise HTTPException(409, "Проданий акаунт не прибирається")
    offer = db.get(ShopOffer, offer_id)
    db.delete(row)
    db.flush()
    if offer:
        _recount(db, offer)
    db.commit()


def _order_out(row: ShopOrder) -> ShopOrderOut:
    return ShopOrderOut(
        id=row.id,
        order_number=row.order_number,
        offer_id=row.offer_id,
        customer_id=row.customer_id,
        title=row.title,
        geo=row.geo,
        qty=row.qty,
        price=float(row.price),
        total=float(row.total),
        buyer=row.buyer or "",
        contact=row.contact or "",
        note=row.note or "",
        status=row.status,
        delivery_status=row.delivery_status or "none",
        delivered_at=row.delivered_at,
        refunded_at=row.refunded_at,
        created_at=row.created_at,
    )


def _customer_out(row: ShopCustomer) -> ShopCustomerOut:
    return ShopCustomerOut(
        id=row.id,
        telegram_id=row.telegram_id,
        username=row.username or "",
        first_name=row.first_name or "",
        balance=float(row.balance),
        total_spent=float(row.total_spent),
        orders_count=int(row.orders_count or 0),
        created_at=row.created_at,
        last_seen_at=row.last_seen_at,
    )


def _deposit_out(row: ShopDeposit) -> ShopDepositOut:
    return ShopDepositOut(
        id=row.id,
        customer_id=row.customer_id,
        network=row.network,
        wallet_address=row.wallet_address,
        base_amount=float(row.base_amount),
        exact_amount=float(row.exact_amount),
        tx_hash=row.tx_hash,
        status=row.status,
        expires_at=row.expires_at,
        paid_at=row.paid_at,
        created_at=row.created_at,
    )


def _set_shop_cookie(response: Response, customer_id: uuid.UUID) -> None:
    response.set_cookie(
        SHOP_COOKIE,
        make_customer_token(customer_id),
        max_age=30 * 24 * 3600,
        httponly=True,
        samesite="none" if settings.cookie_secure else "lax",
        secure=settings.cookie_secure,
        path="/",
    )


def current_customer(request: Request, db: Session = Depends(get_db)) -> ShopCustomer:
    cid = read_customer_token(request.cookies.get(SHOP_COOKIE))
    if not cid:
        raise HTTPException(401, "Войдите через Telegram")
    customer = db.get(ShopCustomer, cid)
    if not customer:
        raise HTTPException(401, "Сессия истекла, войдите снова")
    return customer


@router.get("/orders/summary", response_model=ShopOrderSummary)
def order_summary(db: Session = Depends(get_db), _: User = Depends(shop_reader)):
    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)
    since = now - timedelta(hours=24)
    new = int(db.scalar(select(func.count()).select_from(ShopOrder).where(ShopOrder.status == "new")) or 0)
    recent_sales = int(
        db.scalar(
            select(func.count())
            .select_from(ShopOrder)
            .where(ShopOrder.status != "cancelled", ShopOrder.created_at >= since)
        )
        or 0
    )
    pending_deposits = int(
        db.scalar(
            select(func.count())
            .select_from(ShopDeposit)
            .where(ShopDeposit.status == "pending", ShopDeposit.expires_at > now)
        )
        or 0
    )
    recent_deposits = int(
        db.scalar(
            select(func.count())
            .select_from(ShopDeposit)
            .where(ShopDeposit.status.in_(["paid", "manual"]), ShopDeposit.paid_at >= since)
        )
        or 0
    )
    latest_order_at = db.scalar(select(func.max(ShopOrder.created_at)))
    latest_deposit_at = db.scalar(select(func.max(ShopDeposit.created_at)))
    return ShopOrderSummary(
        new=new,
        recent_sales=recent_sales,
        pending_deposits=pending_deposits,
        recent_deposits=recent_deposits,
        latest_order_at=latest_order_at,
        latest_deposit_at=latest_deposit_at,
    )


@router.get("/orders", response_model=list[ShopOrderOut])
def list_orders(status: str | None = None, db: Session = Depends(get_db), _: User = Depends(shop_reader)):
    if status and status not in ORDER_STATUSES:
        raise HTTPException(422, "Невідомий статус")
    query = select(ShopOrder).order_by(ShopOrder.created_at.desc())
    if status:
        query = query.where(ShopOrder.status == status)
    return [_order_out(row) for row in db.scalars(query.limit(300)).all()]


@router.post("/orders", response_model=ShopOrderOut, status_code=201)
def create_order(body: ShopOrderIn, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    offer = db.get(ShopOffer, body.offer_id)
    if not offer:
        raise HTTPException(404, "Позицію не знайдено")
    total = round(float(offer.price) * body.qty, 2)
    row = ShopOrder(
        offer_id=offer.id,
        title=offer.title,
        geo=offer.geo,
        qty=body.qty,
        price=offer.price,
        total=total,
        buyer=body.buyer.strip(),
        contact=body.contact.strip(),
        note=body.note.strip(),
        status="new",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _order_out(row)


@router.patch("/orders/{order_id}", response_model=ShopOrderOut)
def update_order(order_id: uuid.UUID, body: ShopOrderPatch, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    row = db.get(ShopOrder, order_id)
    if not row:
        raise HTTPException(404, "Замовлення не знайдено")
    if body.status is not None:
        if body.status not in ORDER_STATUSES:
            raise HTTPException(422, "Невідомий статус")
        row.status = body.status
    if body.buyer is not None:
        row.buyer = body.buyer.strip()
    if body.contact is not None:
        row.contact = body.contact.strip()
    if body.note is not None:
        row.note = body.note.strip()
    db.commit()
    db.refresh(row)
    return _order_out(row)


# ---- Public / Customer Mini App & Storefront ----

@router.get("/config")
def public_shop_config(db: Session = Depends(get_db)):
    cfg = get_shop_settings(db)
    return {
        "bot_username": cfg["bot_username"],
        "bot_configured": cfg["bot_configured"],
        "support_handle": cfg["support_handle"],
        "min_deposit": float(cfg["min_deposit"]),
        "default_network": cfg["default_network"],
        "networks": available_networks(cfg),
    }


@router.post("/auth/webapp", response_model=ShopCustomerOut)
def auth_webapp(body: ShopWebAppAuthIn, response: Response, db: Session = Depends(get_db)):
    try:
        tg_user = validate_webapp_init_data(body.init_data)
    except ValueError as exc:
        raise HTTPException(401, str(exc))
    customer = upsert_customer(
        db,
        telegram_id=int(tg_user["id"]),
        username=str(tg_user.get("username") or ""),
        first_name=str(tg_user.get("first_name") or ""),
    )
    db.commit()
    db.refresh(customer)
    _set_shop_cookie(response, customer.id)
    return _customer_out(customer)


@router.post("/auth/start")
def auth_start(db: Session = Depends(get_db)):
    cfg = get_shop_settings(db)
    tok = create_login_token(db)
    bot_user = cfg.get("bot_username") or ""
    deep_link = f"https://t.me/{bot_user}?start=login_{tok.token}" if bot_user else ""
    return {
        "token": tok.token,
        "bot_username": bot_user,
        "deep_link": deep_link,
        "expires_at": tok.expires_at,
    }


@router.get("/auth/poll/{token}")
def auth_poll(token: str, response: Response, db: Session = Depends(get_db)):
    from datetime import datetime, timezone

    row = db.get(ShopLoginToken, token)
    if not row:
        raise HTTPException(404, "Токен входа не найден")
    if row.expires_at < datetime.now(timezone.utc):
        return {"status": "expired", "customer": None}
    if row.status == "confirmed" and row.customer_id:
        customer = db.get(ShopCustomer, row.customer_id)
        if customer:
            row.status = "consumed"
            db.commit()
            _set_shop_cookie(response, customer.id)
            return {"status": "authenticated", "customer": _customer_out(customer)}
    return {"status": row.status, "customer": None}


@router.post("/auth/logout", status_code=204)
def auth_logout(response: Response):
    response.delete_cookie(SHOP_COOKIE, path="/")


@router.get("/me", response_model=ShopCustomerOut)
def shop_me(customer: ShopCustomer = Depends(current_customer)):
    return _customer_out(customer)


@router.get("/me/orders", response_model=list[ShopOrderOut])
def my_orders(customer: ShopCustomer = Depends(current_customer), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(ShopOrder)
        .where(ShopOrder.customer_id == customer.id)
        .order_by(ShopOrder.created_at.desc())
        .limit(100)
    ).all()
    return [_order_out(row) for row in rows]


@router.get("/me/orders/{order_id}/file")
def my_order_file(order_id: uuid.UUID, customer: ShopCustomer = Depends(current_customer), db: Session = Depends(get_db)):
    order = db.get(ShopOrder, order_id)
    if not order or order.customer_id != customer.id:
        raise HTTPException(404, "Заказ не найден")
    lines = get_order_lines(db, order)
    if not lines:
        raise HTTPException(404, "Файл заказа пуст")
    filename = f"order_{order.order_number or order.id.hex[:8]}.txt"
    return PlainTextResponse(
        "\n".join(lines) + "\n",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/me/orders/{order_id}/resend")
def my_order_resend(order_id: uuid.UUID, customer: ShopCustomer = Depends(current_customer), db: Session = Depends(get_db)):
    order = db.get(ShopOrder, order_id)
    if not order or order.customer_id != customer.id:
        raise HTTPException(404, "Заказ не найден")
    sent = resend_order_delivery(db, order)
    return {"sent": sent, "delivery_status": order.delivery_status}


@router.get("/me/deposits", response_model=list[ShopDepositOut])
def my_deposits(customer: ShopCustomer = Depends(current_customer), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(ShopDeposit)
        .where(ShopDeposit.customer_id == customer.id)
        .order_by(ShopDeposit.created_at.desc())
        .limit(30)
    ).all()
    return [_deposit_out(row) for row in rows]


@router.post("/deposits", response_model=ShopDepositOut, status_code=201)
def customer_create_deposit(body: ShopDepositIn, customer: ShopCustomer = Depends(current_customer), db: Session = Depends(get_db)):
    dep = create_deposit(db, customer.id, body.amount, body.network)
    return _deposit_out(dep)


@router.post("/deposits/{deposit_id}/check", response_model=ShopDepositOut)
def customer_check_deposit(deposit_id: uuid.UUID, customer: ShopCustomer = Depends(current_customer), db: Session = Depends(get_db)):
    dep = db.get(ShopDeposit, deposit_id)
    if not dep or dep.customer_id != customer.id:
        raise HTTPException(404, "Заявка не найдена")
    if dep.status == "pending":
        poll_blockchain_deposits(db)
        db.refresh(dep)
    return _deposit_out(dep)


@router.post("/checkout")
def customer_checkout(body: ShopCheckoutIn, customer: ShopCustomer = Depends(current_customer), db: Session = Depends(get_db)):
    order, lines = checkout_order(db, customer.id, body.offer_id, body.qty)
    db.refresh(customer)
    return {
        "order": _order_out(order),
        "balance": float(customer.balance),
        "delivered_count": len(lines),
    }


# ---- Admin Store Management, Customers, Deposits, Analytics, Settings ----

@router.get("/orders/{order_id}/accounts")
def admin_order_accounts(order_id: uuid.UUID, db: Session = Depends(get_db), _: User = Depends(shop_reader)):
    order = db.get(ShopOrder, order_id)
    if not order:
        raise HTTPException(404, "Замовлення не знайдено")
    rows = db.scalars(
        select(ShopAccount)
        .where(ShopAccount.order_id == order.id)
        .order_by(ShopAccount.sold_at.asc(), ShopAccount.created_at.asc())
    ).all()
    return [
        {
            "id": str(row.id),
            "login": mask_login(row.login),
            "fb_user_id": row.fb_user_id,
            "status": row.status,
            "sold_at": row.sold_at,
        }
        for row in rows
    ]


@router.post("/orders/{order_id}/resend")
def admin_resend_order(order_id: uuid.UUID, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    order = db.get(ShopOrder, order_id)
    if not order:
        raise HTTPException(404, "Замовлення не знайдено")
    sent = resend_order_delivery(db, order)
    return {"sent": sent, "delivery_status": order.delivery_status}


@router.post("/orders/{order_id}/refund", response_model=ShopOrderOut)
def admin_refund_order(order_id: uuid.UUID, body: ShopRefundIn, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    order = db.get(ShopOrder, order_id)
    if not order:
        raise HTTPException(404, "Замовлення не знайдено")
    updated = refund_order(db, order, note=body.note)
    return _order_out(updated)


@router.get("/customers", response_model=list[ShopCustomerOut])
def admin_list_customers(db: Session = Depends(get_db), _: User = Depends(shop_reader)):
    rows = db.scalars(select(ShopCustomer).order_by(ShopCustomer.last_seen_at.desc()).limit(300)).all()
    return [_customer_out(row) for row in rows]


@router.post("/customers/{customer_id}/adjust", response_model=ShopCustomerOut)
def admin_adjust_customer(customer_id: uuid.UUID, body: ShopBalanceAdjustIn, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    from decimal import Decimal

    updated = adjust_customer_balance(db, customer_id, Decimal(str(body.delta)), note=body.note)
    return _customer_out(updated)


@router.get("/deposits", response_model=list[ShopDepositOut])
def admin_list_deposits(status: str | None = None, db: Session = Depends(get_db), _: User = Depends(shop_reader)):
    q = select(ShopDeposit).order_by(ShopDeposit.created_at.desc()).limit(200)
    if status:
        q = q.where(ShopDeposit.status == status)
    return [_deposit_out(row) for row in db.scalars(q).all()]


@router.post("/deposits/{deposit_id}/confirm", response_model=ShopDepositOut)
def admin_confirm_deposit(deposit_id: uuid.UUID, body: ShopDepositConfirmIn, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    dep = credit_deposit(db, deposit_id, tx_hash=body.tx_hash, manual=True)
    return _deposit_out(dep)


@router.get("/analytics")
def admin_shop_analytics(days: int = 30, db: Session = Depends(get_db), _: User = Depends(shop_reader)):
    cfg = get_shop_settings(db)
    threshold = int(cfg.get("low_stock_threshold") or 5)
    return build_analytics(db, days=max(0, min(days, 365)), low_stock_threshold=threshold)


@router.get("/settings")
def admin_get_settings(db: Session = Depends(get_db), _: User = Depends(shop_reader)):
    return get_shop_settings(db)


@router.patch("/settings")
def admin_update_settings(body: ShopSettingsIn, db: Session = Depends(get_db), _: User = Depends(shop_writer)):
    return save_shop_settings(db, body.model_dump(exclude_none=True))
