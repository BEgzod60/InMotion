"""exam format parts (IELTS / SAT sections)

Revision ID: e8b3c1d5a7f2
Revises: d7a52b91c3e4
Create Date: 2026-10-30

Additive only: one new table. Nothing existing is altered.
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = 'e8b3c1d5a7f2'
down_revision: Union[str, None] = 'd7a52b91c3e4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "exam_parts",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("category_id", sa.String(36), sa.ForeignKey("categories.id"), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False, server_default="section"),
        sa.Column("title", sa.String(128), nullable=False),
        sa.Column("summary", sa.String(255), nullable=True),
        sa.Column("duration_minutes", sa.Integer, nullable=True),
        sa.Column("detail", sa.String(64), nullable=True),
        sa.Column("icon", sa.String(64), nullable=False, server_default="ClipboardList"),
        sa.Column("order", sa.Integer, nullable=False, server_default="0"),
    )
    op.create_index("ix_exam_parts_category_id", "exam_parts", ["category_id"])


def downgrade() -> None:
    op.drop_index("ix_exam_parts_category_id", table_name="exam_parts")
    op.drop_table("exam_parts")
