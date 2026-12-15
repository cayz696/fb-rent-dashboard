from __future__ import annotations

import asyncio
import io
import logging
import sys
import uuid
from pathlib import Path

# Дозволяємо боту напряму використовувати моделі й сервіси з apps/api
API_DIR = Path(__file__).resolve().parents[2] / "api"
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import (
    BufferedInputFile,
    CallbackQuery,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    Message,
    WebAppInfo,
)
from fastapi import HTTPException
from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models import ShopAccount, ShopDeposit, ShopOffer, ShopOrder
from app.services.shop_commerce import build_analytics, checkout_order, confirm_login_token, get_order_lines, upsert_customer
from app.services.shop_payments import available_networks, create_deposit, get_shop_settings, poll_blockchain_deposits
from app.services.shop_telegram import admin_chat_ids, notify_admin

log = logging.getLogger("fbrent.shop.bot")

CATEGORIES = [
    ("facebook-ads", "🎯 Facebook Ads"),
    ("autoreg", "⚡ Автореги"),
    ("fp", "📄 Fan Page"),
    ("bm", "🏢 Business Manager"),
    ("rk", "📊 Рекламные кабинеты"),
]

router = Router()


class TopupStates(StatesGroup):
    waiting_amount = State()


class SupportStates(StatesGroup):
    waiting_message = State()


def _main_kb(webapp_url: str) -> InlineKeyboardMarkup:
    rows: list[list[InlineKeyboardButton]] = []
    if webapp_url and webapp_url.startswith("https://"):
        rows.append([InlineKeyboardButton(text="🛍 Открыть магазин (Mini App)", web_app=WebAppInfo(url=webapp_url))])
        rows.append([InlineKeyboardButton(text="🌐 Открыть сайт в браузере", url=webapp_url)])
    rows.append([
        InlineKeyboardButton(text="📦 Каталог", callback_data="menu:catalog"),
        InlineKeyboardButton(text="💰 Баланс", callback_data="menu:balance"),
    ])
    rows.append([
        InlineKeyboardButton(text="🧾 Мои заказы", callback_data="menu:orders"),
        InlineKeyboardButton(text="💬 Поддержка", callback_data="menu:support"),
    ])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def _offer_stock_map(db) -> dict[uuid.UUID, int]:
    rows = db.execute(
        select(ShopAccount.offer_id, func.count())
        .where(ShopAccount.status == "available")
        .group_by(ShopAccount.offer_id)
    ).all()
    return {oid: int(cnt) for oid, cnt in rows}


@router.message(CommandStart())
async def cmd_start(message: Message, command: CommandObject, state: FSMContext):
    await state.clear()
    user = message.from_user
    if not user:
        return
    args = (command.args or "").strip()

    with SessionLocal() as db:
        cfg = get_shop_settings(db)
        if args.startswith("login_"):
            tok = args.removeprefix("login_").strip()
            customer = confirm_login_token(
                db,
                token=tok,
                telegram_id=user.id,
                username=user.username or "",
                first_name=user.first_name or "",
            )
            if customer:
                await message.answer(
                    "✅ <b>Вход на сайт подтверждён!</b>\n"
                    "Можете вернуться в браузер — сессия активируется автоматически.",
                    reply_markup=_main_kb(cfg.get("webapp_url") or ""),
                )
                return
            await message.answer("⚠️ Ссылка для входа устарела. Запросите новую на сайте.")
            return

        customer = upsert_customer(db, user.id, username=user.username or "", first_name=user.first_name or "")
        db.commit()
        balance = float(customer.balance)
        webapp_url = cfg.get("webapp_url") or ""

    await message.answer(
        f"👋 <b>Skull Partners — магазин аккаунтов Facebook</b>\n\n"
        f"Ваш ID: <code>{user.id}</code>\n"
        f"Баланс: <b>{balance:.2f} USDT</b>\n\n"
        f"Открывайте Mini App кнопкой ниже или покупайте прямо здесь. "
        f"После оплаты файл <code>order_номер.txt</code> придёт в этот чат.",
        reply_markup=_main_kb(webapp_url),
    )


@router.callback_query(F.data == "menu:home")
async def cb_home(call: CallbackQuery, state: FSMContext):
    await state.clear()
    with SessionLocal() as db:
        cfg = get_shop_settings(db)
        customer = upsert_customer(db, call.from_user.id, call.from_user.username or "", call.from_user.first_name or "")
        db.commit()
        balance = float(customer.balance)
        webapp_url = cfg.get("webapp_url") or ""
    await call.message.edit_text(
        f"<b>Skull Partners</b>\n"
        f"Баланс: <b>{balance:.2f} USDT</b>\n\n"
        f"Выберите действие:",
        reply_markup=_main_kb(webapp_url),
    )
    await call.answer()


@router.callback_query(F.data == "menu:catalog")
async def cb_catalog(call: CallbackQuery):
    with SessionLocal() as db:
        offers = list(db.scalars(select(ShopOffer).where(ShopOffer.active.is_(True))).all())
        stocks = _offer_stock_map(db)
    rows: list[list[InlineKeyboardButton]] = []
    for slug, label in CATEGORIES:
        cat_offers = [o for o in offers if o.category == slug]
        in_stock = sum(1 for o in cat_offers if stocks.get(o.id, 0) > 0)
        rows.append([InlineKeyboardButton(text=f"{label} ({in_stock} в наличии)", callback_data=f"cat:{slug}")])
    rows.append([InlineKeyboardButton(text="← Главная", callback_data="menu:home")])
    await call.message.edit_text("<b>📦 Выберите раздел каталога:</b>", reply_markup=InlineKeyboardMarkup(inline_keyboard=rows))
    await call.answer()


@router.callback_query(F.data.startswith("cat:"))
async def cb_category(call: CallbackQuery):
    slug = call.data.split(":", 1)[1]
    with SessionLocal() as db:
        offers = list(
            db.scalars(
                select(ShopOffer)
                .where(ShopOffer.active.is_(True), ShopOffer.category == slug)
                .order_by(ShopOffer.sort_order, ShopOffer.created_at)
            ).all()
        )
        stocks = _offer_stock_map(db)
    rows: list[list[InlineKeyboardButton]] = []
    for o in offers[:25]:
        st = stocks.get(o.id, 0)
        mark = f"{st} шт." if st > 0 else "нет"
        rows.append([
            InlineKeyboardButton(
                text=f"{o.title[:34]} · {float(o.price):.2f}$ ({mark})",
                callback_data=f"offer:{o.id}:1",
            )
        ])
    rows.append([InlineKeyboardButton(text="← Разделы", callback_data="menu:catalog")])
    await call.message.edit_text(
        f"<b>Позиции раздела</b> (показано {len(offers[:25])}):",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=rows),
    )
    await call.answer()


@router.callback_query(F.data.startswith("offer:"))
async def cb_offer(call: CallbackQuery):
    _, oid_str, qty_str = call.data.split(":", 2)
    qty = max(1, int(qty_str))
    with SessionLocal() as db:
        offer = db.get(ShopOffer, uuid.UUID(oid_str))
        if not offer or not offer.active:
            await call.answer("Позиция не найдена", show_alert=True)
            return
        stock = _offer_stock_map(db).get(offer.id, 0)
        if stock > 0:
            qty = min(qty, stock)
        customer = upsert_customer(db, call.from_user.id, call.from_user.username or "", call.from_user.first_name or "")
        db.commit()
        balance = float(customer.balance)
        price = float(offer.price)
        total = price * qty
        tags = " · ".join(offer.tags or [])

    kb_rows: list[list[InlineKeyboardButton]] = []
    if stock > 0:
        kb_rows.append([
            InlineKeyboardButton(text="−", callback_data=f"offer:{offer.id}:{max(1, qty - 1)}"),
            InlineKeyboardButton(text=f"{qty} шт.", callback_data="noop"),
            InlineKeyboardButton(text="+", callback_data=f"offer:{offer.id}:{min(stock, qty + 1)}"),
        ])
        kb_rows.append([
            InlineKeyboardButton(text=f"✅ Купить за {total:.2f} USDT", callback_data=f"buy:{offer.id}:{qty}")
        ])
    else:
        kb_rows.append([InlineKeyboardButton(text="Нет в наличии", callback_data="noop")])
    kb_rows.append([InlineKeyboardButton(text="← Назад к разделу", callback_data=f"cat:{offer.category}")])

    await call.message.edit_text(
        f"<b>{offer.title}</b>\n"
        f"ГЕО: {offer.geo}\n"
        f"{f'Теги: {tags}' if tags else ''}\n\n"
        f"Цена: <b>{price:.2f} USDT</b> / шт.\n"
        f"В наличии: <b>{stock} шт.</b>\n"
        f"К оплате ({qty} шт.): <b>{total:.2f} USDT</b>\n"
        f"Ваш баланс: <b>{balance:.2f} USDT</b>",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=kb_rows),
    )
    await call.answer()


@router.callback_query(F.data.startswith("buy:"))
async def cb_buy(call: CallbackQuery):
    _, oid_str, qty_str = call.data.split(":", 2)
    qty = max(1, int(qty_str))
    try:
        with SessionLocal() as db:
            customer = upsert_customer(db, call.from_user.id, call.from_user.username or "", call.from_user.first_name or "")
            db.commit()
            order, _ = checkout_order(db, customer.id, uuid.UUID(oid_str), qty)
            num = order.order_number
            total = float(order.total)
            title = order.title
            sent = order.delivery_status == "sent"
    except HTTPException as exc:
        await call.answer(str(exc.detail), show_alert=True)
        return

    status_line = "Файл уже отправлен в этот чат ⬆️" if sent else "Нажмите «Мои заказы», чтобы забрать файл."
    await call.message.edit_text(
        f"✅ <b>Заказ #{num} оплачен!</b>\n"
        f"{title} × {qty} шт. — <b>{total:.2f} USDT</b>\n\n"
        f"{status_line}",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="🧾 Мои заказы", callback_data="menu:orders")],
            [InlineKeyboardButton(text="← Главная", callback_data="menu:home")],
        ]),
    )
    await call.answer("Покупка выполнена!")


@router.callback_query(F.data == "menu:balance")
async def cb_balance(call: CallbackQuery, state: FSMContext):
    await state.clear()
    with SessionLocal() as db:
        customer = upsert_customer(db, call.from_user.id, call.from_user.username or "", call.from_user.first_name or "")
        db.commit()
        cfg = get_shop_settings(db)
        nets = available_networks(cfg)
        balance = float(customer.balance)
        spent = float(customer.total_spent)
        orders_cnt = int(customer.orders_count or 0)

    kb_rows: list[list[InlineKeyboardButton]] = []
    if nets:
        for net in nets:
            kb_rows.append([InlineKeyboardButton(text=f"➕ Пополнить ({net['label']})", callback_data=f"topup_net:{net['network']}")])
    kb_rows.append([InlineKeyboardButton(text="← Главная", callback_data="menu:home")])

    note = "" if nets else "\n\n⚠️ Кошелёк пополнения ещё не настроен администратором."
    await call.message.edit_text(
        f"💰 <b>Ваш баланс: {balance:.2f} USDT</b>\n"
        f"Заказов: <b>{orders_cnt}</b> · Потрачено: <b>{spent:.2f} USDT</b>{note}",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=kb_rows),
    )
    await call.answer()


@router.callback_query(F.data.startswith("topup_net:"))
async def cb_topup_net(call: CallbackQuery, state: FSMContext):
    net = call.data.split(":", 1)[1]
    await state.update_data(network=net)
    kb = InlineKeyboardMarkup(inline_keyboard=[
        [
            InlineKeyboardButton(text="10 USDT", callback_data=f"topup_amt:{net}:10"),
            InlineKeyboardButton(text="25 USDT", callback_data=f"topup_amt:{net}:25"),
            InlineKeyboardButton(text="50 USDT", callback_data=f"topup_amt:{net}:50"),
        ],
        [
            InlineKeyboardButton(text="100 USDT", callback_data=f"topup_amt:{net}:100"),
            InlineKeyboardButton(text="250 USDT", callback_data=f"topup_amt:{net}:250"),
        ],
        [InlineKeyboardButton(text="✏️ Ввести свою сумму", callback_data=f"topup_custom:{net}")],
        [InlineKeyboardButton(text="← Назад", callback_data="menu:balance")],
    ])
    await call.message.edit_text(f"<b>Пополнение USDT ({net})</b>\nВыберите сумму:", reply_markup=kb)
    await call.answer()


@router.callback_query(F.data.startswith("topup_custom:"))
async def cb_topup_custom(call: CallbackQuery, state: FSMContext):
    net = call.data.split(":", 1)[1]
    await state.set_state(TopupStates.waiting_amount)
    await state.update_data(network=net)
    await call.message.answer(f"Введите сумму пополнения в USDT (сеть {net}), например <code>75</code>:")
    await call.answer()


async def _send_deposit_invoice(target_msg: Message, user_id: int, username: str, first_name: str, net: str, amount: float, edit: bool = False):
    try:
        with SessionLocal() as db:
            customer = upsert_customer(db, user_id, username, first_name)
            db.commit()
            dep = create_deposit(db, customer.id, amount, net)
            dep_id = str(dep.id)
            wallet = dep.wallet_address
            exact = float(dep.exact_amount)
            base = float(dep.base_amount)
    except HTTPException as exc:
        await target_msg.answer(f"⚠️ {exc.detail}")
        return

    text = (
        f"💳 <b>Счёт на пополнение ({net})</b>\n\n"
        f"Переведите <b>ТОЧНУЮ</b> сумму:\n"
        f"<code>{exact:.2f}</code> USDT\n\n"
        f"На адрес кошелька ({net}):\n"
        f"<code>{wallet}</code>\n\n"
        f"На баланс зачислится <b>{base:.2f} USDT</b> автоматически в течение 1–2 минут после подтверждения сети.\n"
        f"Счёт действителен 30 минут."
    )
    kb = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="🔄 Проверить оплату", callback_data=f"check_dep:{dep_id}")],
        [InlineKeyboardButton(text="← Баланс", callback_data="menu:balance")],
    ])
    if edit:
        await target_msg.edit_text(text, reply_markup=kb)
    else:
        await target_msg.answer(text, reply_markup=kb)


@router.callback_query(F.data.startswith("topup_amt:"))
async def cb_topup_amt(call: CallbackQuery):
    _, net, amt_str = call.data.split(":", 2)
    await _send_deposit_invoice(
        call.message,
        call.from_user.id,
        call.from_user.username or "",
        call.from_user.first_name or "",
        net,
        float(amt_str),
        edit=True,
    )
    await call.answer()


@router.message(TopupStates.waiting_amount)
async def msg_topup_amount(message: Message, state: FSMContext):
    data = await state.get_data()
    net = data.get("network", "TRC20")
    try:
        amt = float((message.text or "").replace(",", ".").strip())
    except ValueError:
        await message.answer("Введите число, например <code>50</code>:")
        return
    await state.clear()
    await _send_deposit_invoice(
        message,
        message.from_user.id,
        message.from_user.username or "",
        message.from_user.first_name or "",
        net,
        amt,
        edit=False,
    )


@router.callback_query(F.data.startswith("check_dep:"))
async def cb_check_dep(call: CallbackQuery):
    dep_id = uuid.UUID(call.data.split(":", 1)[1])
    with SessionLocal() as db:
        poll_blockchain_deposits(db)
        dep = db.get(ShopDeposit, dep_id)
        if not dep:
            await call.answer("Заявка не найдена", show_alert=True)
            return
        status = dep.status
        base = float(dep.base_amount)
    if status in ("paid", "manual"):
        await call.message.edit_text(
            f"✅ <b>Оплата получена!</b> Зачислено +{base:.2f} USDT.",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="← Главная", callback_data="menu:home")]]),
        )
        await call.answer("Оплачено!")
    elif status == "expired":
        await call.answer("Срок действия счёта истёк. Создайте новый.", show_alert=True)
    else:
        await call.answer("Транзакция ещё не подтверждена в сети. Попробуйте через 30 секунд.", show_alert=True)


@router.callback_query(F.data == "menu:orders")
async def cb_orders(call: CallbackQuery):
    with SessionLocal() as db:
        customer = upsert_customer(db, call.from_user.id, call.from_user.username or "", call.from_user.first_name or "")
        db.commit()
        orders = list(
            db.scalars(
                select(ShopOrder)
                .where(ShopOrder.customer_id == customer.id)
                .order_by(ShopOrder.created_at.desc())
                .limit(10)
            ).all()
        )
    if not orders:
        await call.message.edit_text(
            "🧾 <b>У вас пока нет заказов.</b>",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[
                [InlineKeyboardButton(text="📦 Открыть каталог", callback_data="menu:catalog")],
                [InlineKeyboardButton(text="← Главная", callback_data="menu:home")],
            ]),
        )
        await call.answer()
        return

    rows = [
        [
            InlineKeyboardButton(
                text=f"#{o.order_number or '—'} · {o.title[:26]} ({o.qty} шт.)",
                callback_data=f"dl_order:{o.id}",
            )
        ]
        for o in orders
    ]
    rows.append([InlineKeyboardButton(text="← Главная", callback_data="menu:home")])
    await call.message.edit_text(
        "<b>🧾 Ваши последние заказы</b>\nНажмите на заказ, чтобы получить файл <code>order_номер.txt</code>:",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=rows),
    )
    await call.answer()


@router.callback_query(F.data.startswith("dl_order:"))
async def cb_download_order(call: CallbackQuery):
    oid = uuid.UUID(call.data.split(":", 1)[1])
    with SessionLocal() as db:
        customer = upsert_customer(db, call.from_user.id, call.from_user.username or "", call.from_user.first_name or "")
        order = db.get(ShopOrder, oid)
        if not order or order.customer_id != customer.id:
            await call.answer("Заказ не найден", show_alert=True)
            return
        lines = get_order_lines(db, order)
        num = order.order_number or order.id.hex[:8]
        title = order.title
        qty = order.qty
    if not lines:
        await call.answer("В заказе нет привязанных аккаунтов", show_alert=True)
        return
    buf = ("\n".join(lines) + "\n").encode("utf-8")
    doc = BufferedInputFile(buf, filename=f"order_{num}.txt")
    await call.message.answer_document(doc, caption=f"Заказ #{num} · {title} ({qty} шт.)")
    await call.answer("Файл отправлен")


@router.callback_query(F.data == "menu:support")
async def cb_support(call: CallbackQuery, state: FSMContext):
    with SessionLocal() as db:
        cfg = get_shop_settings(db)
        handle = cfg.get("support_handle") or ""
    await state.set_state(SupportStates.waiting_message)
    extra = f"\nПрямой контакт: @{handle}" if handle else ""
    await call.message.edit_text(
        f"💬 <b>Поддержка и замена</b>{extra}\n\n"
        f"Напишите номер заказа и описание проблемы одним сообщением — мы передадим его оператору.",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="← Отмена", callback_data="menu:home")]]),
    )
    await call.answer()


@router.message(SupportStates.waiting_message)
async def msg_support(message: Message, state: FSMContext):
    await state.clear()
    user = message.from_user
    contact = f"@{user.username}" if user and user.username else f"tg:{user.id if user else '?'}"
    notify_admin(
        f"🆘 <b>Обращение в поддержку магазина</b>\n"
        f"От: {user.first_name if user else ''} ({contact}, ID <code>{user.id if user else ''}</code>)\n\n"
        f"{message.text or ''}"
    )
    await message.answer("✅ Сообщение отправлено оператору. Мы ответим вам в ближайшее время.")


@router.message(Command("admin"))
async def cmd_admin(message: Message):
    user = message.from_user
    if not user or str(user.id) not in set(admin_chat_ids()):
        return
    with SessionLocal() as db:
        stats_7 = build_analytics(db, days=7)
        stats_30 = build_analytics(db, days=30)
        pending_deps = int(
            db.scalar(select(func.count()).select_from(ShopDeposit).where(ShopDeposit.status == "pending")) or 0
        )
    low = "\n".join(
        f"• {item['title'][:32]} — <b>{item['stock']} шт.</b>" for item in stats_30["low_stock"][:5]
    ) or "Все позиции в норме"
    await message.answer(
        f"📊 <b>Сводка Skull Partners</b>\n\n"
        f"<b>За 7 дней:</b>\n"
        f"Выручка: <b>{stats_7['revenue']:.2f} USDT</b> ({stats_7['orders_count']} зам., {stats_7['units_sold']} шт.)\n"
        f"Пополнения: <b>{stats_7['deposits']:.2f} USDT</b>\n\n"
        f"<b>За 30 дней:</b>\n"
        f"Выручка: <b>{stats_30['revenue']:.2f} USDT</b> · Ср. чек: <b>{stats_30['avg_check']:.2f} USDT</b>\n"
        f"Покупателей: <b>{stats_30['customers_total']}</b> · На балансах: <b>{stats_30['customers_balance']:.2f} USDT</b>\n"
        f"Ожидают оплаты: <b>{pending_deps}</b>\n\n"
        f"<b>Низкий остаток:</b>\n{low}"
    )


@router.callback_query(F.data == "noop")
async def cb_noop(call: CallbackQuery):
    await call.answer()


async def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    token = settings.effective_shop_bot_token
    if not token:
        raise RuntimeError("Укажите SHOP_BOT_TOKEN (или TELEGRAM_BOT_TOKEN) в .env")
    bot = Bot(token=token, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher(storage=MemoryStorage())
    dp.include_router(router)
    log.info("Skull Partners Shop Bot started (polling)")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
