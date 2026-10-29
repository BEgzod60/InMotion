"""student reviews

Revision ID: d7a52b91c3e4
Revises: c4f81a2d9e30
Create Date: 2026-10-30

Additive only: one new table. Nothing existing is altered.
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = 'd7a52b91c3e4'
down_revision: Union[str, None] = 'c4f81a2d9e30'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "reviews",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("rating", sa.Integer, nullable=False),
        sa.Column("text", sa.Text, nullable=False),
        sa.Column("exam_label", sa.String(64), nullable=True),
        sa.Column("is_published", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_reviews_user_id", "reviews", ["user_id"], unique=True)
    op.create_index("ix_reviews_is_published", "reviews", ["is_published"])


def downgrade() -> None:
    op.drop_index("ix_reviews_is_published", table_name="reviews")
    op.drop_index("ix_reviews_user_id", table_name="reviews")
    op.drop_table("reviews")
