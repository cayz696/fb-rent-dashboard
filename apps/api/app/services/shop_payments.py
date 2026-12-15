from __future__ import annotations

import logging
import random
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import httpx
from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import ShopCustomer, ShopDeposit, ShopLedger, SystemState
from app.services.shop_telegram import notify_admin, send_tg_message

log = logging.getLogger("fbrent.shop.payments")

SHOP_SETTINGS_KEY = "shop_settings"
SUPPORTED_NETWORKS = {"TRC20", "BEP20", "TON"}
TRC20_USDT_CONTRACT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"
BEP20_USDT_CONTRACT = "0x55d398326f99059fF775485246999027B3197955"
TON_USDT_MASTER = "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs"

DEFAULT_SETTINGS = {
    "wallet_trc20": "",
    "wallet_bep20": "",
    "wallet_ton": "",
    "default_network": "TRC20",
    "min_deposit": 5.0,
    "deposit_ttl_minutes": 30,
    "support_handle": "",
    "bot_username": "",
    "webapp_url": "",
    "low_stock_threshold": 5,
    "notify_restock": True,
}


def get_shop_settings(db: Session) -> dict:
    row = db.get(SystemState, SHOP_SETTINGS_KEY)
    stored = dict(row.value) if row and isinstance(row.value, dict) else {}
    out = {**DEFAULT_SETTINGS, **stored}
    if not out["bot_username"] and settings.shop_bot_username:
        out["bot_username"] = settings.shop_bot_username.lstrip("@")
    if not out["webapp_url"] and settings.shop_webapp_url:
        out["webapp_url"] = settings.shop_webapp_url
    out["bot_configured"] = bool(settings.effective_shop_bot_token)
    return out


def save_shop_settings(db: Session, updates: dict) -> dict:
    row = db.get(SystemState, SHOP_SETTINGS_KEY)
    cur = dict(row.value) if row and isinstance(row.value, dict) else {}
    for key in DEFAULT_SETTINGS:
        if key in updates and updates[key] is not None:
            val = updates[key]
            if isinstance(val, str):
                val = val.strip()
                if key in ("bot_username", "support_handle"):
                    val = val.lstrip("@")
            cur[key] = val
    if cur.get("default_network") not in SUPPORTED_NETWORKS:
        cur["default_network"] = "TRC20"
    if not row:
        row = SystemState(key=SHOP_SETTINGS_KEY, value=cur)
        db.add(row)
    else:
        row.value = cur
    db.commit()
    return get_shop_settings(db)


def wallet_for_network(cfg: dict, network: str) -> str:
    net = (network or cfg.get("default_network") or "TRC20").upper()
    if net == "TRC20":
        return str(cfg.get("wallet_trc20") or "").strip()
    if net == "BEP20":
        return str(cfg.get("wallet_bep20") or "").strip()
    if net == "TON":
        return str(cfg.get("wallet_ton") or "").strip()
    return ""


def available_networks(cfg: dict) -> list[dict]:
    out = []
    for net, label in [("TRC20", "USDT TRC-20 (Tron)"), ("TON", "USDT TON"), ("BEP20", "USDT BEP-20 (BSC)")]:
        addr = wallet_for_network(cfg, net)
        if addr:
            out.append({"network": net, "label": label, "wallet_address": addr})
    return out


def create_deposit(db: Session, customer_id: uuid.UUID, amount: float, network: str | None = None) -> ShopDeposit:
    cfg = get_shop_settings(db)
    min_dep = float(cfg.get("min_deposit") or 5.0)
    if amount < min_dep or amount > 50000:
        raise HTTPException(422, f"Сумма пополнения должна быть от {min_dep:.2f} до 50000 USDT")

    net = (network or cfg.get("default_network") or "TRC20").upper()
    if net not in SUPPORTED_NETWORKS:
        raise HTTPException(422, "Неподдерживаемая сеть")
    wallet = wallet_for_network(cfg, net)
    if not wallet:
        raise HTTPException(400, f"Кошелёк для сети {net} ещё не настроен администратором")

    now = datetime.now(timezone.utc)
    ttl_min = max(10, min(180, int(cfg.get("deposit_ttl_minutes") or 30)))

    # Mark expired pending deposits
    expired = db.scalars(
        select(ShopDeposit).where(ShopDeposit.status == "pending", ShopDeposit.expires_at < now)
    ).all()
    for row in expired:
        row.status = "expired"

    # Find currently occupied exact_amount values for this wallet & network
    active_amounts = set(
        Decimal(str(val)).quantize(Decimal("0.01"))
        for val in db.scalars(
            select(ShopDeposit.exact_amount).where(
                ShopDeposit.status == "pending",
                ShopDeposit.network == net,
                ShopDeposit.wallet_address == wallet,
            )
        ).all()
    )

    base = Decimal(str(round(amount, 2))).quantize(Decimal("0.01"))
    exact = None
    candidates = list(range(1, 99))
    random.shuffle(candidates)
    for cents in candidates:
        probe = (base + Decimal(cents) / Decimal(100)).quantize(Decimal("0.01"))
        if probe not in active_amounts:
            exact = probe
            break
    if exact is None:
        raise HTTPException(503, "Слишком много одновременных заявок на эту сумму, укажите другую сумму")

    deposit = ShopDeposit(
        customer_id=customer_id,
        network=net,
        wallet_address=wallet,
        base_amount=base,
        exact_amount=exact,
        status="pending",
        expires_at=now + timedelta(minutes=ttl_min),
    )
    db.add(deposit)
    db.commit()
    db.refresh(deposit)
    return deposit


def credit_deposit(
    db: Session,
    deposit_id: uuid.UUID,
    tx_hash: str | None = None,
    manual: bool = False,
) -> ShopDeposit:
    """Ідемпотентне зарахування поповнення на баланс покупця."""
    dep = db.scalar(select(ShopDeposit).where(ShopDeposit.id == deposit_id).with_for_update())
    if not dep:
        raise HTTPException(404, "Заявка на пополнение не найдена")
    if dep.status in ("paid", "manual"):
        return dep

    clean_hash = (tx_hash or "").strip() or None
    if clean_hash:
        exists = db.scalar(select(ShopDeposit.id).where(ShopDeposit.tx_hash == clean_hash, ShopDeposit.id != dep.id))
        if exists:
            raise HTTPException(409, "Эта транзакция уже была зачислена ранее")

    customer = db.scalar(select(ShopCustomer).where(ShopCustomer.id == dep.customer_id).with_for_update())
    if not customer:
        raise HTTPException(404, "Покупатель не найден")

    credit_amount = Decimal(str(dep.base_amount)).quantize(Decimal("0.01"))
    new_balance = (Decimal(str(customer.balance)) + credit_amount).quantize(Decimal("0.01"))
    now = datetime.now(timezone.utc)

    customer.balance = new_balance
    dep.status = "manual" if manual else "paid"
    dep.tx_hash = clean_hash
    dep.paid_at = now

    db.add(
        ShopLedger(
            customer_id=customer.id,
            kind="deposit",
            amount=credit_amount,
            balance_after=new_balance,
            ref_id=str(dep.id),
            note=f"Пополнение {dep.network} ({float(dep.exact_amount):.2f} USDT)" + (f" · {clean_hash[:12]}…" if clean_hash else ""),
        )
    )
    db.commit()
    db.refresh(dep)

    send_tg_message(
        customer.telegram_id,
        f"✅ <b>Баланс пополнен!</b>\n"
        f"Зачислено: <b>+{float(credit_amount):.2f} USDT</b> ({dep.network})\n"
        f"Текущий баланс: <b>{float(new_balance):.2f} USDT</b>",
    )
    contact = f"@{customer.username}" if customer.username else f"tg:{customer.telegram_id}"
    notify_admin(
        f"💸 <b>Пополнение +{float(credit_amount):.2f} USDT</b> ({dep.network})\n"
        f"Покупатель: {customer.first_name or contact} ({contact})\n"
        f"Точная сумма: {float(dep.exact_amount):.2f} USDT\n"
        f"Способ: {'ручное подтверждение' if manual else 'авто-проверка блокчейна'}"
    )
    return dep


def _fetch_trc20_transfers(wallet: str) -> list[tuple[str, Decimal, int]]:
    headers = {}
    if settings.trongrid_api_key:
        headers["TRON-PRO-API-KEY"] = settings.trongrid_api_key
    url = f"https://api.trongrid.io/v1/accounts/{wallet}/transactions/trc20"
    params = {"only_confirmed": "true", "only_to": "true", "limit": 50, "contract_address": TRC20_USDT_CONTRACT}
    with httpx.Client(timeout=12) as client:
        resp = client.get(url, params=params, headers=headers)
        if resp.status_code != 200:
            return []
        data = resp.json().get("data") or []
    out: list[tuple[str, Decimal, int]] = []
    for tx in data:
        if tx.get("to") != wallet:
            continue
        tx_id = str(tx.get("transaction_id") or "")
        raw_val = tx.get("value")
        ts_ms = int(tx.get("block_timestamp") or 0)
        if not tx_id or raw_val is None:
            continue
        amt = (Decimal(str(raw_val)) / Decimal(10**6)).quantize(Decimal("0.01"))
        out.append((tx_id, amt, ts_ms))
    return out


def _fetch_bep20_transfers(wallet: str) -> list[tuple[str, Decimal, int]]:
    if not settings.bscscan_api_key:
        return []
    url = "https://api.bscscan.com/api"
    params = {
        "module": "account",
        "action": "tokentx",
        "contractaddress": BEP20_USDT_CONTRACT,
        "address": wallet,
        "page": 1,
        "offset": 40,
        "sort": "desc",
        "apikey": settings.bscscan_api_key,
    }
    with httpx.Client(timeout=12) as client:
        resp = client.get(url, params=params)
        if resp.status_code != 200:
            return []
        rows = resp.json().get("result")
        if not isinstance(rows, list):
            return []
    out: list[tuple[str, Decimal, int]] = []
    w_low = wallet.lower()
    for tx in rows:
        if str(tx.get("to") or "").lower() != w_low:
            continue
        tx_id = str(tx.get("hash") or "")
        decimals = int(tx.get("tokenDecimal") or 18)
        raw_val = tx.get("value")
        ts_ms = int(tx.get("timeStamp") or 0) * 1000
        if not tx_id or raw_val is None:
            continue
        amt = (Decimal(str(raw_val)) / (Decimal(10) ** decimals)).quantize(Decimal("0.01"))
        out.append((tx_id, amt, ts_ms))
    return out


def _fetch_ton_transfers(wallet: str) -> list[tuple[str, Decimal, int]]:
    headers = {}
    if settings.tonapi_key:
        headers["Authorization"] = f"Bearer {settings.tonapi_key}"
    url = f"https://tonapi.io/v2/accounts/{wallet}/events"
    with httpx.Client(timeout=12) as client:
        resp = client.get(url, params={"limit": 30}, headers=headers)
        if resp.status_code != 200:
            return []
        events = resp.json().get("events") or []
    out: list[tuple[str, Decimal, int]] = []
    for ev in events:
        event_id = str(ev.get("event_id") or "")
        ts_ms = int(ev.get("timestamp") or 0) * 1000
        for act in ev.get("actions") or []:
            if act.get("type") != "JettonTransfer":
                continue
            jt = act.get("JettonTransfer") or {}
            jetton = (jt.get("jetton") or {}).get("symbol", "")
            if jetton.upper() not in ("USD₮", "USDT"):
                continue
            raw_val = jt.get("amount")
            decimals = int((jt.get("jetton") or {}).get("decimals") or 6)
            if not event_id or raw_val is None:
                continue
            amt = (Decimal(str(raw_val)) / (Decimal(10) ** decimals)).quantize(Decimal("0.01"))
            out.append((event_id, amt, ts_ms))
    return out


def poll_blockchain_deposits(db: Session) -> int:
    """Перевіряє активні (та нещодавно прострочені до 2г) USDT-поповнення і чистить старі неоплачені > 24г."""
    now = datetime.now(timezone.utc)

    # 1. Видаляємо неоплачені прострочені заявки старші за 24 години
    cutoff = now - timedelta(hours=24)
    deleted = db.execute(
        delete(ShopDeposit).where(ShopDeposit.status == "expired", ShopDeposit.created_at < cutoff)
    ).rowcount
    if deleted:
        db.commit()

    # 2. Переводимо прострочені pending -> expired
    pending = list(db.scalars(select(ShopDeposit).where(ShopDeposit.status == "pending")).all())
    changed = False
    active: list[ShopDeposit] = []
    for dep in pending:
        if dep.expires_at < now:
            dep.status = "expired"
            changed = True
        else:
            active.append(dep)
    if changed:
        db.commit()

    # 3. Також даємо grace-період 2 години для запізнілих переказів (якщо цю суму ще не зайняв новий pending)
    grace_since = now - timedelta(hours=2)
    recent_expired = list(
        db.scalars(
            select(ShopDeposit).where(
                ShopDeposit.status == "expired",
                ShopDeposit.expires_at >= grace_since,
                ShopDeposit.tx_hash.is_(None),
            )
        ).all()
    )
    active_keys = {(d.network, d.wallet_address, Decimal(str(d.exact_amount)).quantize(Decimal("0.01"))) for d in active}
    candidates = list(active)
    for dep in recent_expired:
        key = (dep.network, dep.wallet_address, Decimal(str(dep.exact_amount)).quantize(Decimal("0.01")))
        if key not in active_keys:
            candidates.append(dep)

    if not candidates:
        return 0

    by_wallet: dict[tuple[str, str], list[ShopDeposit]] = {}
    for dep in candidates:
        by_wallet.setdefault((dep.network, dep.wallet_address), []).append(dep)

    credited = 0
    for (network, wallet), deps in by_wallet.items():
        try:
            if network == "TRC20":
                transfers = _fetch_trc20_transfers(wallet)
            elif network == "BEP20":
                transfers = _fetch_bep20_transfers(wallet)
            elif network == "TON":
                transfers = _fetch_ton_transfers(wallet)
            else:
                continue
        except Exception:
            log.exception("blockchain poll failed for %s %s", network, wallet)
            continue

        for tx_hash, amount, ts_ms in transfers:
            if db.scalar(select(ShopDeposit.id).where(ShopDeposit.tx_hash == tx_hash)):
                continue
            for dep in deps:
                if dep.status in ("paid", "manual"):
                    continue
                created_ms = int(dep.created_at.timestamp() * 1000) - 60_000
                if ts_ms and ts_ms < created_ms:
                    continue
                expected = Decimal(str(dep.exact_amount)).quantize(Decimal("0.01"))
                if amount == expected:
                    credit_deposit(db, dep.id, tx_hash=tx_hash, manual=False)
                    credited += 1
                    break
    return credited
