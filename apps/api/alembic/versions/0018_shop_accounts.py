"""accounts inside a shop offer

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-07 14:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0018"
down_revision: Union[str, Sequence[str], None] = "0017"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "shop_accounts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("offer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("shop_offers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("login", sa.String(256), nullable=False),
        sa.Column("fb_user_id", sa.String(32), nullable=False),
        sa.Column("payload", sa.Text(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="available"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_shop_accounts_offer_id", "shop_accounts", ["offer_id"])
    op.create_index("ix_shop_accounts_fb_user_id", "shop_accounts", ["fb_user_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_shop_accounts_fb_user_id", table_name="shop_accounts")
    op.drop_index("ix_shop_accounts_offer_id", table_name="shop_accounts")
    op.drop_table("shop_accounts")
