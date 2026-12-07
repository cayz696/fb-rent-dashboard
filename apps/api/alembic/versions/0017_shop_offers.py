"""shop offers for the public storefront

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-07 12:50:00.000000

"""
from typing import Sequence, Union
import json
import uuid

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0017"
down_revision: Union[str, Sequence[str], None] = "0016"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SEED = [
    ("us-fp-bm-2008", "facebook-ads", "🇺🇸 FB + FP + BM (30day+) 2008–2016", "США", 25.99, 0, ["KING", "FP", "1 BM", "без сим", "2008–2016"]),
    ("ua-fp-14", "facebook-ads", "🇺🇦 FB + FP (14day+) БЕЗ SIM", "Украина", 14.5, 16, ["KING", "FP", "без сим"]),
    ("pl-fp-14", "facebook-ads", "🇵🇱 FB + FP (14day+) БЕЗ SIM", "Польша", 15.99, 27, ["KING", "FP", "без сим"]),
    ("asia-king", "facebook-ads", "Asia King 2024–2026", "Азия", 8, 64, ["KING", "без сим", "почта"]),
    ("us-fp-14", "facebook-ads", "🇺🇸 FB + FP (14day+) БЕЗ SIM", "США", 15.99, 0, ["KING", "FP", "без сим"]),
    ("ua-fp-21", "facebook-ads", "🇺🇦 FB + FP (21day+) БЕЗ SIM", "Украина", 15.99, 41, ["KING", "FP", "без сим"]),
    ("ua-king-100-8rk", "facebook-ads", "🇺🇦 1KING (100day) + FP + 8 RK", "Украина", 70, 10, ["1 KING", "100 day", "FP", "8 RK"]),
    ("us-king-7", "facebook-ads", "🇺🇸 KING FB (7day+)", "США", 3, 0, ["KING", "без сим", "почта"]),
    ("ua-fp-bm-sim", "facebook-ads", "🇺🇦 FB + FP + BM (14day+) + SIM", "Украина", 19.99, 0, ["KING", "FP", "SIM", "BM"]),
    ("ph-king-9old", "facebook-ads", "🇵🇭 KING OLD (2FA) + 9 accs Old", "Филиппины", 70, 0, ["OLD", "2FA", "9 accs"]),
    ("ph-2king-9old", "facebook-ads", "🇵🇭 2 KING OLD (2FA) + 9 accs OLD", "Филиппины", 80, 0, ["2 KING", "2FA", "2022"]),
    ("ua-fp-bm-60", "facebook-ads", "🇺🇦 FB + FP + 1/2 BM (60day+) БЕЗ SIM", "Украина", 31, 0, ["KING", "FP", "BM", "60 day"]),
    ("ua-2king", "facebook-ads", "🇺🇦 2KING (100day) + 2FP + 5BM + 5RK", "Украина", 130, 17, ["2 KING", "2 FP", "5 BM", "5 RK"]),
    ("ph-king-250", "facebook-ads", "🇵🇭 KING OLD 250$ (2025)", "Филиппины", 45, 9, ["OLD", "2FA", "лимит 250"]),
    ("us-old-bm-2024", "facebook-ads", "🇺🇸 FB OLD + BM (30day+) 2024–2025", "США", 18.99, 0, ["KING", "1 BM", "без сим", "почта"]),
    ("ua-fp-bm-30", "facebook-ads", "🇺🇦 FB + FP + 1/2 BM (30day+) БЕЗ SIM", "Украина", 21.99, 0, ["KING", "FP", "BM", "почта"]),
    ("us-king-2025", "facebook-ads", "🇺🇸 1KING 2025 + 1FP 5000 + 2BM", "США", 38, 0, ["1 KING", "FP", "2 BM"]),
    ("ph-king-9new", "facebook-ads", "🇵🇭 KING OLD (2FA) + 9 accs new", "Филиппины", 30, 0, ["OLD", "2FA", "9 new"]),
    ("ua-fp-2bm", "facebook-ads", "🇺🇦 FB + FP + 2BM (14day+) БЕЗ SIM", "Украина", 17.99, 0, ["KING", "FP", "2 BM"]),
    ("ua-fp-sim", "facebook-ads", "🇺🇦 FB + FP (14day+) + SIM", "Украина", 17.99, 0, ["KING", "FP", "SIM"]),
    ("us-2king-9rk", "facebook-ads", "🇺🇸 2KING USA OLD + 9 RK OLD", "США", 60, 0, ["2 KING", "9 RK", "2008–2023"]),
    ("us-king-5rk", "facebook-ads", "🇺🇸 KING USA OLD + 5 RK OLD", "США", 30, 0, ["KING", "5 RK", "2009–2023"]),
    ("us-fp-2bm", "facebook-ads", "🇺🇸 FB + FP + 2BM (14day+) БЕЗ SIM", "США", 17.99, 0, ["KING", "FP", "2 BM"]),
    ("pl-fp-2bm", "facebook-ads", "🇵🇱 FB + FP + 2BM (14day+) БЕЗ SIM", "Польша", 17.99, 0, ["KING", "FP", "2 BM"]),
    ("ua-king-100-5", "facebook-ads", "🇺🇦 1KING (100day) + 1FP + 5BM + 5RK", "Украина", 110, 9, ["1 KING", "FP", "5 BM", "5 RK"]),
    ("us-king-fp-7", "facebook-ads", "🇺🇸 KING FB + FP (7day+)", "США", 4, 0, ["KING", "FP", "без сим"]),
    ("us-autoreg", "autoreg", "🇺🇸 Авторег FB + почта с доступом", "США", 1.8, 120, ["авторег", "почта", "без сим"]),
    ("ua-autoreg", "autoreg", "🇺🇦 Авторег FB без сим", "Украина", 1.4, 80, ["авторег", "без сим"]),
    ("pl-autoreg", "autoreg", "🇵🇱 Авторег FB + 2FA", "Польша", 2.1, 40, ["авторег", "2FA", "почта"]),
    ("us-fp", "fp", "🇺🇸 FP (New Type)", "США", 6.5, 30, ["FP", "new"]),
    ("ua-fp-5k", "fp", "🇺🇦 FP 5 000 подписчиков", "Украина", 12, 14, ["FP", "5k"]),
    ("ph-fp-old", "fp", "🇵🇭 FP OLD", "Филиппины", 9, 8, ["FP", "OLD"]),
    ("bm-250", "bm", "BM лимит 250", "США", 22, 11, ["BM", "лимит 250"]),
    ("bm-native", "bm", "2 родных BM + почта", "Украина", 18, 6, ["2 BM", "почта"]),
    ("bm-mail", "bm", "BM + почта с доступом", "Польша", 15, 20, ["BM", "почта"]),
    ("rk-us", "rk", "🇺🇸 Рекламный кабинет, лимит от 50", "США", 19, 7, ["РК", "лимит"]),
    ("rk-ua", "rk", "🇺🇦 Рекламный кабинет после селфи", "Украина", 24, 4, ["РК", "селфи"]),
]


def upgrade() -> None:
    op.create_table(
        "shop_offers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("slug", sa.String(64), nullable=False),
        sa.Column("category", sa.String(32), nullable=False),
        sa.Column("title", sa.String(256), nullable=False),
        sa.Column("geo", sa.String(64), nullable=False),
        sa.Column("price", sa.Numeric(12, 2), nullable=False),
        sa.Column("stock", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tags", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_shop_offers_slug", "shop_offers", ["slug"], unique=True)
    op.create_index("ix_shop_offers_category", "shop_offers", ["category"])
    stmt = sa.text(
        "INSERT INTO shop_offers (id, slug, category, title, geo, price, stock, tags, active, sort_order) "
        "VALUES (:id, :slug, :category, :title, :geo, :price, :stock, CAST(:tags AS jsonb), true, :sort_order)"
    )
    conn = op.get_bind()
    for index, row in enumerate(SEED):
        slug, category, title, geo, price, stock, tags = row
        conn.execute(stmt, {
            "id": uuid.uuid4(),
            "slug": slug,
            "category": category,
            "title": title,
            "geo": geo,
            "price": price,
            "stock": stock,
            "tags": json.dumps(tags, ensure_ascii=False),
            "sort_order": index,
        })


def downgrade() -> None:
    op.drop_index("ix_shop_offers_category", table_name="shop_offers")
    op.drop_index("ix_shop_offers_slug", table_name="shop_offers")
    op.drop_table("shop_offers")
