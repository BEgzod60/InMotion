"""telegram deep-link login requests

Revision ID: c4f81a2d9e30
Revises: a1c3e5f70b21
Create Date: 2026-10-29

Additive only: one new table. Nothing existing is altered.
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = 'c4f81a2d9e30'
down_revision: Union[str, None] = 'a1c3e5f70b21'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "telegram_login_requests",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("start_token", sa.String(64), nullable=False),
        sa.Column("poll_token_hash", sa.String(64), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("next_path", sa.String(255), nullable=False, server_default="/app"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_telegram_login_requests_start_token",
        "telegram_login_requests",
        ["start_token"],
        unique=True,
    )
    op.create_index(
        "ix_telegram_login_requests_poll_token_hash",
        "telegram_login_requests",
        ["poll_token_hash"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_telegram_login_requests_poll_token_hash", table_name="telegram_login_requests"
    )
    op.drop_index(
        "ix_telegram_login_requests_start_token", table_name="telegram_login_requests"
    )
    op.drop_table("telegram_login_requests")
