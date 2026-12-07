from __future__ import annotations

import re
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import can_write, current_user, has_section
from app.core.db import get_db
from app.models import ShopAccount, ShopOffer, User
from app.schemas.api import ShopAccountList, ShopAccountOut, ShopAccountsIn, ShopAccountsResult, ShopOfferIn, ShopOfferOut
from app.services.shop_vault import delivery_line, mask_login, parse_account_line, seal

router = APIRouter(prefix="/api/shop", tags=["shop"])

CATEGORIES = {"facebook-ads", "autoreg", "fp", "bm", "rk"}
_SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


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


def _apply(row: ShopOffer, body: ShopOfferIn, db: Session, current: uuid.UUID | None) -> None:
    if body.category not in CATEGORIES:
        raise HTTPException(422, "Невідомий розділ")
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
