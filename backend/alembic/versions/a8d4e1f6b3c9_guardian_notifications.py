"""guardian notification preferences and Telegram delivery queue

Additive: two new tables.

Revision ID: a8d4e1f6b3c9
Revises: f7c3b8d1a9e2
Create Date: 2026-11-04 20:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a8d4e1f6b3c9'
down_revision: Union[str, None] = 'f7c3b8d1a9e2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'guardian_preferences',
        sa.Column('user_id', sa.String(length=36), nullable=False),
        sa.Column('telegram_enabled', sa.Boolean(), nullable=False),
        sa.Column('include_scores', sa.Boolean(), nullable=False),
        sa.Column('notify_exams', sa.Boolean(), nullable=False),
        sa.Column('notify_results', sa.Boolean(), nullable=False),
        sa.Column('notify_announcements', sa.Boolean(), nullable=False),
        sa.Column('weekly_report', sa.String(length=8), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("weekly_report in ('off','weekly','monthly')", name='ck_guardian_pref_weekly'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('user_id'),
    )
    op.create_table(
        'guardian_deliveries',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('guardian_id', sa.String(length=36), nullable=False),
        sa.Column('student_id', sa.String(length=36), nullable=False),
        sa.Column('event', sa.String(length=32), nullable=False),
        sa.Column('dedupe_key', sa.String(length=160), nullable=False),
        sa.Column('params', sa.JSON(), nullable=False),
        sa.Column('status', sa.String(length=10), nullable=False),
        sa.Column('attempts', sa.Integer(), nullable=False),
        sa.Column('next_attempt_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('last_error', sa.String(length=255), nullable=True),
        sa.Column('sent_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status in ('queued','sending','sent','failed','skipped')", name='ck_guardian_delivery_status'),
        sa.ForeignKeyConstraint(['guardian_id'], ['users.id']),
        sa.ForeignKeyConstraint(['student_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('dedupe_key', name='uq_guardian_delivery_dedupe'),
    )
    op.create_index('ix_guardian_deliveries_guardian_id', 'guardian_deliveries', ['guardian_id'])
    op.create_index('ix_guardian_deliveries_due', 'guardian_deliveries', ['status', 'next_attempt_at'])


def downgrade() -> None:
    op.drop_table('guardian_deliveries')
    op.drop_table('guardian_preferences')
