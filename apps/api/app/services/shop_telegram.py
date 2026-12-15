from __future__ import annotations

import hashlib
import hmac
import json
import logging
import threading
import time
from urllib.parse import parse_qsl

import httpx

from app.core.config import settings

log = logging.getLogger("fbrent.shop.telegram")


def bot_token() -> str:
    return settings.effective_shop_bot_token


def admin_chat_id() -> str:
    return settings.effective_shop_admin_chat_id


def admin_chat_ids() -> list[str]:
    raw = admin_chat_id()
    if not raw:
        return []
    return [part.strip() for part in raw.replace(";", ",").split(",") if part.strip()]


def validate_webapp_init_data(init_data: str, token: str | None = None, max_age_seconds: int = 86400) -> dict:
    """Перевіряє підпис Telegram Mini App initData за офіційним алгоритмом HMAC-SHA256."""
    tok = (token or bot_token()).strip()
    if not tok:
        raise ValueError("Токен Telegram-бота не налаштовано на сервері")
    raw = (init_data or "").strip()
    if not raw:
        raise ValueError("Порожній initData")

    pairs = dict(parse_qsl(raw, keep_blank_values=True))
    received_hash = pairs.pop("hash", "")
    if not received_hash:
        raise ValueError("Відсутній підпис hash у initData")

    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret_key = hmac.new(b"WebAppData", tok.encode("utf-8"), hashlib.sha256).digest()
    expected_hash = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_hash, received_hash):
        raise ValueError("Невірний підпис Telegram Mini App")

    auth_date_raw = pairs.get("auth_date", "0")
    try:
        auth_date = int(auth_date_raw)
    except ValueError as exc:
        raise ValueError("Некоректний auth_date") from exc
    if max_age_seconds > 0 and abs(time.time() - auth_date) > max_age_seconds:
        raise ValueError("Сесія Telegram застаріла, відкрийте магазин повторно")

    user_raw = pairs.get("user")
    if not user_raw:
        raise ValueError("У initData немає даних користувача")
    try:
        user = json.loads(user_raw)
    except json.JSONDecodeError as exc:
        raise ValueError("Пошкоджений JSON користувача") from exc
    if not isinstance(user, dict) or not user.get("id"):
        raise ValueError("У initData відсутній Telegram ID")
    return user


def send_tg_message(chat_id: int | str, text: str, reply_markup: dict | None = None) -> tuple[bool, str]:
    tok = bot_token()
    if not tok or not chat_id:
        return False, ""
    payload: dict = {
        "chat_id": chat_id,
        "text": text,
        "parse_mode": "HTML",
        "disable_web_page_preview": True,
    }
    if reply_markup:
        payload["reply_markup"] = reply_markup
    try:
        with httpx.Client(timeout=15) as client:
            resp = client.post(f"https://api.telegram.org/bot{tok}/sendMessage", json=payload)
            if resp.status_code == 200:
                data = resp.json()
                msg_id = str(data.get("result", {}).get("message_id", ""))
                return True, msg_id
            log.warning("Telegram sendMessage failed (%s): %s", resp.status_code, resp.text[:300])
    except Exception:
        log.exception("Telegram sendMessage exception")
    return False, ""


def send_order_document(
    telegram_id: int,
    order_number: int,
    title: str,
    qty: int,
    total: float,
    lines: list[str],
) -> tuple[bool, str]:
    """Відправляє файл order_<номер>.txt у чат покупцю через Telegram Bot API."""
    tok = bot_token()
    if not tok or not telegram_id:
        return False, ""
    filename = f"order_{order_number}.txt"
    content = ("\n".join(lines) + "\n").encode("utf-8")
    caption = (
        f"<b>Заказ #{order_number}</b>\n"
        f"{title}\n"
        f"Кол-во: <b>{qty} шт.</b> · Сумма: <b>{total:.2f} USDT</b>\n\n"
        f"Формат строки: <code>login:pass:email:email_pass:fb_id:2fa</code>\n"
        f"Проверьте вход в течение 24 часов."
    )
    try:
        with httpx.Client(timeout=20) as client:
            resp = client.post(
                f"https://api.telegram.org/bot{tok}/sendDocument",
                data={"chat_id": str(telegram_id), "caption": caption, "parse_mode": "HTML"},
                files={"document": (filename, content, "text/plain")},
            )
            if resp.status_code == 200:
                data = resp.json()
                msg_id = str(data.get("result", {}).get("message_id", ""))
                return True, msg_id
            log.warning("Telegram sendDocument failed (%s): %s", resp.status_code, resp.text[:300])
    except Exception:
        log.exception("Telegram sendDocument exception")
    return False, ""


def notify_admin(text: str) -> None:
    for chat in admin_chat_ids():
        send_tg_message(chat, text)


def broadcast_restock(
    telegram_ids: list[int],
    offer_id: str,
    offer_slug: str,
    title: str,
    geo: str,
    price: float,
    added: int,
    stock: int,
    webapp_url: str = "",
) -> None:
    """Асинхронна розсилка клієнтам у Telegram-бот про поповнення складу позиції."""
    if not bot_token() or not telegram_ids or added <= 0:
        return

    text = (
        f"🔥 <b>Пополнение склада!</b>\n\n"
        f"<b>{title}</b>\n"
        f"ГЕО: {geo} · Цена: <b>{price:.2f} USDT</b>\n"
        f"Добавлено: <b>+{added} шт.</b> (в наличии: <b>{stock} шт.</b>)"
    )
    buttons: list[list[dict]] = []
    base = (webapp_url or "").rstrip("/")
    if base.startswith("https://"):
        product_url = f"{base}/p/{offer_slug}" if base.endswith("/shop") else f"{base}/shop/p/{offer_slug}"
        buttons.append([{"text": "🛍 Открыть в Mini App", "web_app": {"url": product_url}}])
    buttons.append([{"text": "📦 Купить в боте", "callback_data": f"offer:{offer_id}:1"}])
    markup = {"inline_keyboard": buttons}

    unique_ids = list(dict.fromkeys(int(tid) for tid in telegram_ids if tid))

    def _run():
        sent = 0
        for tid in unique_ids:
            ok, _ = send_tg_message(tid, text, reply_markup=markup)
            if ok:
                sent += 1
            time.sleep(0.05)
        log.info("restock broadcast for %s: sent %d/%d", offer_slug, sent, len(unique_ids))

    threading.Thread(target=_run, daemon=True).start()
