"""shop customers, deposits, ledger, login tokens, and order delivery fields

Revision ID: 0020
Revises: 0019
Create Date: 2026-12-14 11:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0020"
down_revision: Union[str, Sequence[str], None] = "0019"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "shop_customers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("telegram_id", sa.BigInteger(), nullable=False),
        sa.Column("username", sa.String(128), nullable=False, server_default=""),
        sa.Column("first_name", sa.String(128), nullable=False, server_default=""),
        sa.Column("balance", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("total_spent", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("orders_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_shop_customers_telegram_id", "shop_customers", ["telegram_id"], unique=True)

    op.add_column("shop_orders", sa.Column("order_number", sa.BigInteger(), nullable=True))
    op.add_column("shop_orders", sa.Column("customer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("shop_customers.id", ondelete="SET NULL"), nullable=True))
    op.add_column("shop_orders", sa.Column("delivery_status", sa.String(16), nullable=False, server_default="none"))
    op.add_column("shop_orders", sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("shop_orders", sa.Column("tg_message_id", sa.String(64), nullable=False, server_default=""))
    op.add_column("shop_orders", sa.Column("refunded_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_shop_orders_order_number", "shop_orders", ["order_number"], unique=True)
    op.create_index("ix_shop_orders_customer_id", "shop_orders", ["customer_id"])

    op.add_column("shop_accounts", sa.Column("order_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("shop_orders.id", ondelete="SET NULL"), nullable=True))
    op.add_column("shop_accounts", sa.Column("sold_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_shop_accounts_order_id", "shop_accounts", ["order_id"])

    op.create_table(
        "shop_deposits",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("shop_customers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("network", sa.String(16), nullable=False, server_default="TRC20"),
        sa.Column("wallet_address", sa.String(128), nullable=False),
        sa.Column("base_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("exact_amount", sa.Numeric(12, 4), nullable=False),
        sa.Column("tx_hash", sa.String(128), nullable=True),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_shop_deposits_customer_id", "shop_deposits", ["customer_id"])
    op.create_index("ix_shop_deposits_exact_amount", "shop_deposits", ["exact_amount"])
    op.create_index("ix_shop_deposits_status", "shop_deposits", ["status"])
    op.create_index("ix_shop_deposits_tx_hash", "shop_deposits", ["tx_hash"], unique=True)

    op.create_table(
        "shop_ledger",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("shop_customers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(24), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("balance_after", sa.Numeric(12, 2), nullable=False),
        sa.Column("ref_id", sa.String(64), nullable=False, server_default=""),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_shop_ledger_customer_id", "shop_ledger", ["customer_id"])
    op.create_index("ix_shop_ledger_kind", "shop_ledger", ["kind"])

    op.create_table(
        "shop_login_tokens",
        sa.Column("token", sa.String(64), primary_key=True),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("shop_customers.id", ondelete="CASCADE"), nullable=True),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("shop_login_tokens")
    op.drop_index("ix_shop_ledger_kind", table_name="shop_ledger")
    op.drop_index("ix_shop_ledger_customer_id", table_name="shop_ledger")
    op.drop_table("shop_ledger")
    op.drop_index("ix_shop_deposits_tx_hash", table_name="shop_deposits")
    op.drop_index("ix_shop_deposits_status", table_name="shop_deposits")
    op.drop_index("ix_shop_deposits_exact_amount", table_name="shop_deposits")
    op.drop_index("ix_shop_deposits_customer_id", table_name="shop_deposits")
    op.drop_table("shop_deposits")
    op.drop_index("ix_shop_accounts_order_id", table_name="shop_accounts")
    op.drop_column("shop_accounts", "sold_at")
    op.drop_column("shop_accounts", "order_id")
    op.drop_index("ix_shop_orders_customer_id", table_name="shop_orders")
    op.drop_index("ix_shop_orders_order_number", table_name="shop_orders")
    op.drop_column("shop_orders", "refunded_at")
    op.drop_column("shop_orders", "tg_message_id")
    op.drop_column("shop_orders", "delivered_at")
    op.drop_column("shop_orders", "delivery_status")
    op.drop_column("shop_orders", "customer_id")
    op.drop_column("shop_orders", "order_number")
    op.drop_index("ix_shop_customers_telegram_id", table_name="shop_customers")
    op.drop_table("shop_customers")
