"""subscription plans

Revision ID: f1c9d4e6b8a3
Revises: e8b3c1d5a7f2
Create Date: 2026-10-30

Additive only: one new table. Nothing existing is altered.
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = 'f1c9d4e6b8a3'
down_revision: Union[str, None] = 'e8b3c1d5a7f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "subscription_plans",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("slug", sa.String(64), nullable=False),
        sa.Column("name", sa.String(64), nullable=False),
        sa.Column("price_per_day", sa.Integer, nullable=False),
        sa.Column("price_per_month", sa.Integer, nullable=False),
        sa.Column("tagline", sa.String(255), nullable=True),
        sa.Column("features", sa.JSON, nullable=False),
        sa.Column("cta_label", sa.String(64), nullable=False, server_default="Tanlash"),
        sa.Column("is_recommended", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("order", sa.Integer, nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_subscription_plans_slug", "subscription_plans", ["slug"], unique=True)
    op.create_index("ix_subscription_plans_is_active", "subscription_plans", ["is_active"])


def downgrade() -> None:
    op.drop_index("ix_subscription_plans_is_active", table_name="subscription_plans")
    op.drop_index("ix_subscription_plans_slug", table_name="subscription_plans")
    op.drop_table("subscription_plans")
