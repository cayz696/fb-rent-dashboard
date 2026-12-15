# Skull Partners Shop Bot (`apps/bot`)

Полноценный Telegram-бот магазина:
- Запуск витрины `/shop` как Telegram Mini App (`WebAppInfo`).
- Подтверждение входа из обычного браузера (`/start login_<token>`).
- Каталог, выбор количества и покупка прямо в боте с автовыдачей `order_номер.txt`.
- Пополнение баланса USDT на свой кошелёк (TRC-20 / TON / BEP-20) с проверкой блокчейна.
- История заказов с повторной выгрузкой файла и связь с поддержкой.

## Запуск локально

```bash
cd apps/bot
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m bot.main
```

В корневом `.env` укажите:
- `SHOP_BOT_TOKEN` — токен от `@BotFather`
- `SHOP_BOT_USERNAME` — юзернейм бота (без `@`)
- `SHOP_ADMIN_CHAT_ID` — ваш Telegram ID или ID админ-чата
- `SHOP_WEBAPP_URL` — публичный HTTPS-адрес витрины (например `https://your-domain.com/shop`)
